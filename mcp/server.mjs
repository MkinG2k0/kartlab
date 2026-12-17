#!/usr/bin/env node
/**
 * KartLab Live MCP Server (stdio JSON-RPC 2.0 + local RFC 6455 WebSocket bridge).
 * Zero external dependencies — runs directly on Node.js 18+.
 *
 * Usage:
 *   node mcp/server.mjs
 * Env:
 *   KARTLAB_MCP_PORT (default: 4177)
 */
import http from 'node:http'
import crypto from 'node:crypto'
import readline from 'node:readline'

const PORT = Number(process.env.KARTLAB_MCP_PORT || 4177)
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

// ── Minimal RFC 6455 WebSocket Server ────────────────────────────────────────
const clients = new Set()
const pending = new Map()
let reqSeq = 1

function wsSend(socket, text) {
  if (socket.destroyed) return
  const payload = Buffer.from(text, 'utf8')
  const len = payload.length
  let header
  if (len < 126) {
    header = Buffer.alloc(2)
    header[0] = 0x81
    header[1] = len
  } else if (len < 65536) {
    header = Buffer.alloc(4)
    header[0] = 0x81
    header[1] = 126
    header.writeUInt16BE(len, 2)
  } else {
    header = Buffer.alloc(10)
    header[0] = 0x81
    header[1] = 127
    header.writeBigUInt64BE(BigInt(len), 2)
  }
  socket.write(Buffer.concat([header, payload]))
}

function wsSendPong(socket, payload) {
  if (socket.destroyed) return
  const len = payload.length
  const header = Buffer.alloc(2)
  header[0] = 0x8a
  header[1] = Math.min(len, 125)
  socket.write(Buffer.concat([header, payload.subarray(0, 125)]))
}

function attachWebSocket(socket) {
  let buf = Buffer.alloc(0)
  let fragChunks = []
  let fragOpcode = 0
  const client = { socket, info: null }
  clients.add(client)

  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk])
    while (buf.length >= 2) {
      const b0 = buf[0]
      const b1 = buf[1]
      const fin = (b0 & 0x80) !== 0
      const opcode = b0 & 0x0f
      const masked = (b1 & 0x80) !== 0
      let payloadLen = b1 & 0x7f
      let offset = 2

      if (payloadLen === 126) {
        if (buf.length < 4) return
        payloadLen = buf.readUInt16BE(2)
        offset = 4
      } else if (payloadLen === 127) {
        if (buf.length < 10) return
        payloadLen = Number(buf.readBigUInt64BE(2))
        offset = 10
      }

      const maskLen = masked ? 4 : 0
      if (buf.length < offset + maskLen + payloadLen) return

      const mask = masked ? buf.subarray(offset, offset + 4) : null
      const data = Buffer.from(buf.subarray(offset + maskLen, offset + maskLen + payloadLen))
      buf = buf.subarray(offset + maskLen + payloadLen)

      if (mask) {
        for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3]
      }

      if (opcode === 0x8) {
        socket.end()
        return
      }
      if (opcode === 0x9) {
        wsSendPong(socket, data)
        continue
      }
      if (opcode === 0xa) continue

      if (opcode !== 0x0) {
        fragOpcode = opcode
        fragChunks = [data]
      } else {
        fragChunks.push(data)
      }

      if (fin && fragOpcode === 0x1) {
        const text = Buffer.concat(fragChunks).toString('utf8')
        fragChunks = []
        fragOpcode = 0
        handleClientMessage(client, text)
      }
    }
  })

  const cleanup = () => {
    clients.delete(client)
    for (const [id, p] of pending) {
      if (p.client === client) {
        clearTimeout(p.timer)
        pending.delete(id)
        p.reject(new Error('Вкладка KartLab отключилась во время выполнения команды'))
      }
    }
  }
  socket.on('close', cleanup)
  socket.on('error', cleanup)
}

function handleClientMessage(client, text) {
  let msg
  try {
    msg = JSON.parse(text)
  } catch {
    return
  }
  if (msg.type === 'hello') {
    client.info = msg.info ?? null
    return
  }
  if (msg.id && pending.has(msg.id)) {
    const entry = pending.get(msg.id)
    clearTimeout(entry.timer)
    pending.delete(msg.id)
    if (msg.error) entry.reject(new Error(String(msg.error)))
    else entry.resolve(msg.result)
  }
}

function activeClient() {
  const list = [...clients]
  return list.at(-1)
}

function callBrowser(method, params = {}, timeoutMs = 15000) {
  const client = activeClient()
  if (!client) {
    return Promise.reject(
      new Error(
        `Нет подключённой вкладки KartLab (WebSocket порт ${PORT}). Откройте проект в KartLab в браузере и повторите.`,
      ),
    )
  }
  const id = String(reqSeq++)
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error(`Таймаут ответа от вкладки KartLab (${method})`))
    }, timeoutMs)
    pending.set(id, { resolve, reject, timer, client })
    wsSend(client.socket, JSON.stringify({ id, method, params }))
  })
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(
    JSON.stringify({
      ok: true,
      name: 'kartlab-mcp',
      port: PORT,
      connectedTabs: clients.size,
    }),
  )
})

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key']
  if (!key) {
    socket.destroy()
    return
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + WS_GUID)
    .digest('base64')
  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '',
      '',
    ].join('\r\n'),
  )
  attachWebSocket(socket)
})

server.on('error', (err) => {
  process.stderr.write(`[kartlab-mcp] WebSocket server error on port ${PORT}: ${err.message}\n`)
})

server.listen(PORT, '127.0.0.1', () => {
  process.stderr.write(`[kartlab-mcp] Listening for KartLab browser tabs on ws://127.0.0.1:${PORT}\n`)
})

// ── MCP Tools Catalog ────────────────────────────────────────────────────────
const COORD_SCHEMA = {
  type: 'array',
  items: { type: 'number' },
  minItems: 3,
  maxItems: 3,
  description: '[x, y, z] in millimeters',
}

const KNOT_SCHEMA = {
  type: 'object',
  properties: {
    in: COORD_SCHEMA,
    out: COORD_SCHEMA,
    split: { type: 'boolean' },
  },
}

const SERVER_INSTRUCTIONS = [
  'KartLab 3D Tube Frame CAD conventions (millimeters):',
  '- Coordinate system: X = longitudinal (-X front, +X rear), Y = lateral (0 = symmetry centerline), Z = vertical up (Z = 0 = ground plane).',
  '- LOGICAL DECOMPOSITION & CONTOUR-FIRST RULE: Never fragment continuous multi-segment frames or loops into separate straight `line` segments. Build every continuous same-profile chain as a single `contour` (with `closed: true` for closed perimeters like main bottom loop or rear swingarm loop, and `closed: false` for open multi-bend rails like upper side rails, rear portal/bulkhead, roll hoop, shock tower arch, A-arm V-contours, and lower axle trusses). Reserve `line` strictly for isolated straight crossmembers, vertical risers, single struts, axles, tie rods, and shocks.',
  '- SYMMETRY-FIRST RULE: Use `mirrorAxis: 1` (`mirrorOrigin: [0, 0, 0]`) for symmetric left/right lines, contours, and Beziers instead of duplicating coordinates manually; use `kartlab_mirror_parts` / `kartlab_merge_mirror` when editing existing parts.',
  '- PINNING & AUTO-JOINTS RULE: Always pass `autoPin: true` and `autoJoints: true` in `kartlab_batch_add` (or call `kartlab_auto_pin` / `kartlab_pin_nodes` and `kartlab_set_auto_joints`) so shared nodes between separate contours and crossmembers stay linked during edits and trim cleanly.',
  '- CURVES & ROLL: Use `kartlab_add_bezier` (or `kind: "bezier"`) and contour `knots` / `smoothIndices` for smooth bent tubes, and `rollDeg` to rotate rectangular profiles.',
  '- OBJECTS, PRIMITIVES & FLEXIBLE ROUTES: Before adding or configuring 3D objects/primitives (`kartlab_add_object`, `kartlab_update_object`) or flexible hoses/wires/cables (`route` on contours/beziers), call `kartlab_get_catalog` to inspect exact `params` keys, min/max bounds, defaults, and `route` presets. Use `kartlab_inspect` to read world-space object `snapPoints` (e.g. hub, shock eyes, engine shaft, master cylinder port, caliper banjo, battery +/- terminals) so tubes, brackets, and hoses connect accurately.',
  '- VERIFY: Run `kartlab_inspect` and `kartlab_capture_screenshot` after building.',
].join('\n')

const TOOLS = [
  {
    name: 'kartlab_status',
    description: 'Check if a KartLab browser tab is connected (Home or Editor) and get active project summary.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'kartlab_list_projects',
    description: 'List all saved projects in KartLab (works from both Home page and Editor).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'kartlab_create_project',
    description: 'Create a new empty project in KartLab and open it in the 3D Editor immediately.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', description: 'Project name' },
      },
    },
  },
  {
    name: 'kartlab_open_project',
    description: 'Open an existing project by id or name in the 3D Editor.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
      },
    },
  },
  {
    name: 'kartlab_clear_project',
    description: 'Clear all parts, groups, joints, and pins in the currently open project.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'kartlab_batch_add',
    description:
      'Add multiple contours, Bezier curves, and/or lines in one atomic commit (supports Ctrl+Z, groups, colors, rollDeg, smoothIndices, mirrorAxis, autoPin, and autoJoints). Prefer continuous `contour` polylines for loops/rails/A-arms and `mirrorAxis: 1` for symmetric pairs; enable `autoPin: true` and `autoJoints: true`.',
    inputSchema: {
      type: 'object',
      required: ['items'],
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['line', 'contour', 'bezier'] },
              name: { type: 'string' },
              start: COORD_SCHEMA,
              end: COORD_SCHEMA,
              c1: COORD_SCHEMA,
              c2: COORD_SCHEMA,
              pts: { type: 'array', items: COORD_SCHEMA },
              knots: { type: 'array', items: KNOT_SCHEMA },
              smoothIndices: { type: 'array', items: { type: 'integer' } },
              closed: { type: 'boolean' },
              w: { type: 'number' },
              h: { type: 'number' },
              t: { type: 'number' },
              round: { type: 'boolean' },
              route: {
                type: 'string',
                enum: ['brake_hose', 'wire', 'harness', 'fuel_hose', 'coolant_hose', 'cable'],
                description: 'Optional flexible route type (hose/wire/cable) instead of steel frame tube',
              },
              rollDeg: { type: 'number', description: 'Profile roll angle in degrees' },
              color: { type: 'string' },
              group: { type: 'string' },
              mirrorAxis: { type: 'integer', enum: [0, 1, 2] },
              mirrorOrigin: COORD_SCHEMA,
            },
          },
        },
        autoJoints: { type: 'boolean', description: 'Optionally enable/disable Авто-врез in the same commit' },
        autoPin: { type: 'boolean', description: 'Automatically bind coincident anchor nodes across parts (pins)' },
        pinTolerance: { type: 'number', description: 'Coincidence tolerance in mm for autoPin (default 1.0)' },
      },
    },
  },
  {
    name: 'kartlab_get_project',
    description:
      'Get the full active KartLab project JSON (parts, coordinates, profiles, groups, joints, pins) from the live browser tab.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'kartlab_get_report',
    description:
      'Get the material & cutting list report (meters by profile, cut pieces, trimmed lengths, exact cut angles) plus flexible routes summary (wire/hose lengths, fittings, min bend radii).',
    inputSchema: {
      type: 'object',
      properties: {
        wastePct: { type: 'number', description: 'Waste allowance percentage (default 10)' },
      },
    },
  },
  {
    name: 'kartlab_add_line',
    description:
      'Add a single straight tube segment (crossmember, riser, strut, axle, shock). For multi-segment rails or loops, use `kartlab_add_contour` instead.',
    inputSchema: {
      type: 'object',
      required: ['start', 'end'],
      properties: {
        start: COORD_SCHEMA,
        end: COORD_SCHEMA,
        name: { type: 'string' },
        w: { type: 'number', description: 'Width or outer diameter (mm), default 30' },
        h: { type: 'number', description: 'Height (mm, ignored for round), default 30' },
        t: { type: 'number', description: 'Wall thickness (mm), default 2' },
        round: { type: 'boolean', description: 'Round tube if true, square/rect if false' },
        rollDeg: { type: 'number', description: 'Profile roll angle around tube axis in degrees' },
        color: { type: 'string', description: 'Hex color like #f05a3c' },
        group: { type: 'string', description: 'Group name or group ID' },
        mirrorAxis: {
          type: 'integer',
          enum: [0, 1, 2],
          description: 'Optional symmetry axis (0=X, 1=Y, 2=Z) to create a linked mirrored twin',
        },
        mirrorOrigin: COORD_SCHEMA,
      },
    },
  },
  {
    name: 'kartlab_add_contour',
    description:
      'Add a continuous multi-node contour (open polyline, closed loop, or smooth curve via knots/smoothIndices) to the live KartLab scene.',
    inputSchema: {
      type: 'object',
      required: ['pts'],
      properties: {
        pts: { type: 'array', items: COORD_SCHEMA, minItems: 2 },
        knots: { type: 'array', items: KNOT_SCHEMA },
        smoothIndices: {
          type: 'array',
          items: { type: 'integer' },
          description: 'Node indices to convert into smooth tangent bends automatically',
        },
        closed: { type: 'boolean' },
        name: { type: 'string' },
        w: { type: 'number' },
        h: { type: 'number' },
        t: { type: 'number' },
        round: { type: 'boolean' },
        route: {
          type: 'string',
          enum: ['brake_hose', 'wire', 'harness', 'fuel_hose', 'coolant_hose', 'cable'],
          description: 'Optional flexible route type (hose/wire/cable) instead of steel frame tube',
        },
        rollDeg: { type: 'number', description: 'Profile roll angle in degrees' },
        color: { type: 'string' },
        group: { type: 'string', description: 'Group name or group ID' },
        mirrorAxis: { type: 'integer', enum: [0, 1, 2] },
        mirrorOrigin: COORD_SCHEMA,
      },
    },
  },
  {
    name: 'kartlab_add_bezier',
    description: 'Add a cubic Bezier curved tube (4 points: pts=[start,c1,c2,end] or explicit start/c1/c2/end).',
    inputSchema: {
      type: 'object',
      properties: {
        pts: { type: 'array', items: COORD_SCHEMA, minItems: 4, maxItems: 4 },
        start: COORD_SCHEMA,
        c1: COORD_SCHEMA,
        c2: COORD_SCHEMA,
        end: COORD_SCHEMA,
        name: { type: 'string' },
        w: { type: 'number' },
        h: { type: 'number' },
        t: { type: 'number' },
        round: { type: 'boolean' },
        route: {
          type: ['string', 'null'],
          enum: ['brake_hose', 'wire', 'harness', 'fuel_hose', 'coolant_hose', 'cable', null],
        },
        rollDeg: { type: 'number' },
        color: { type: 'string' },
        group: { type: 'string' },
        mirrorAxis: { type: 'integer', enum: [0, 1, 2] },
        mirrorOrigin: COORD_SCHEMA,
      },
    },
  },
  {
    name: 'kartlab_get_catalog',
    description:
      'Get the full schema catalog of configurable 3D primitives, kart assembly objects (defaults, params keys, min/max bounds, units, hints), and flexible Bezier route presets (wires, brake hoses, cables, coolant/fuel hoses). Call this before kartlab_add_object when setting custom params.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'kartlab_add_object',
    description:
      'Add a configurable 3D primitive (box, cylinder, torus, sphere, cone, capsule, prism, plate) or kart assembly object (wheel, shock, engine, gearbox, fuel_tank, steering, cv_joint, seat, pedals, brake, battery, light, bracket) to the live KartLab scene. Call kartlab_get_catalog first for exact `params` keys and bounds.',
    inputSchema: {
      type: 'object',
      required: ['type'],
      properties: {
        type: {
          type: 'string',
          enum: [
            'box',
            'cylinder',
            'torus',
            'sphere',
            'cone',
            'capsule',
            'prism',
            'plate',
            'wheel',
            'shock',
            'engine',
            'gearbox',
            'fuel_tank',
            'steering',
            'cv_joint',
            'seat',
            'pedals',
            'brake',
            'battery',
            'light',
            'bracket',
          ],
        },
        name: { type: 'string' },
        pos: COORD_SCHEMA,
        rot: {
          type: 'array',
          items: { type: 'number' },
          minItems: 3,
          maxItems: 3,
          description: '[rx, ry, rz] Euler XYZ rotation in degrees',
        },
        params: {
          type: 'object',
          additionalProperties: { type: 'number' },
          description: 'Dimensional parameters in mm / integer segment counts',
        },
        color: { type: 'string', description: 'Hex color like #ffbe18' },
        opacity: { type: 'number', description: 'Opacity 0.05..1 (default 1)' },
        group: { type: 'string', description: 'Group name or ID' },
        mirrorAxis: { type: 'integer', enum: [0, 1, 2] },
        mirrorOrigin: COORD_SCHEMA,
      },
    },
  },
  {
    name: 'kartlab_update_object',
    description:
      'Update an existing primitive/object by id or targetName (name, pos, rot, params, color, opacity, group, hidden). Automatically syncs linked mirrors.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        targetName: { type: 'string' },
        name: { type: 'string' },
        pos: COORD_SCHEMA,
        rot: {
          type: 'array',
          items: { type: 'number' },
          minItems: 3,
          maxItems: 3,
        },
        params: {
          type: 'object',
          additionalProperties: { type: 'number' },
        },
        color: { type: 'string' },
        opacity: { type: ['number', 'null'] },
        group: { type: 'string' },
        hidden: { type: 'boolean' },
      },
    },
  },
  {
    name: 'kartlab_update_part',
    description:
      'Update an existing part by id or name (coordinates, knots, smoothIndices, rollDeg, profile, color, name, group, hidden). Automatically syncs linked mirrors and pins.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Part ID' },
        targetName: { type: 'string', description: 'Part name (if id is omitted)' },
        name: { type: 'string', description: 'New name' },
        pts: { type: 'array', items: COORD_SCHEMA },
        knots: { type: 'array', items: KNOT_SCHEMA },
        smoothIndices: { type: 'array', items: { type: 'integer' } },
        closed: { type: 'boolean' },
        w: { type: 'number' },
        h: { type: 'number' },
        t: { type: 'number' },
        round: { type: 'boolean' },
        route: {
          type: ['string', 'null'],
          enum: ['brake_hose', 'wire', 'harness', 'fuel_hose', 'coolant_hose', 'cable', null],
        },
        rollDeg: { type: 'number' },
        color: { type: 'string' },
        group: { type: 'string', description: 'Group name/ID, or empty string to ungroup' },
        hidden: { type: 'boolean' },
      },
    },
  },
  {
    name: 'kartlab_delete_parts',
    description: 'Delete one or more parts by id, name, or group.',
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' } },
        names: { type: 'array', items: { type: 'string' } },
        group: { type: 'string', description: 'Optional group name or ID' },
        includeMirrors: { type: 'boolean', description: 'Also delete linked mirror peers (default true)' },
      },
    },
  },
  {
    name: 'kartlab_create_group',
    description: 'Create a group (folder) and optionally assign parts to it.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string' },
        partIds: { type: 'array', items: { type: 'string' } },
      },
    },
  },
  {
    name: 'kartlab_pin_nodes',
    description:
      'Bind (pin) coincident anchor nodes across parts so moving one drags all linked parts together. Pass `nodes` (>=2 refs), or `partId`/`partName` + `nodeIndex`, or `coord`.',
    inputSchema: {
      type: 'object',
      properties: {
        nodes: {
          type: 'array',
          minItems: 2,
          items: {
            type: 'object',
            required: ['index'],
            properties: {
              partId: { type: 'string' },
              partName: { type: 'string' },
              index: { type: 'integer' },
            },
          },
        },
        partId: { type: 'string' },
        partName: { type: 'string' },
        nodeIndex: { type: 'integer' },
        coord: COORD_SCHEMA,
        tol: { type: 'number', description: 'Snap tolerance in mm (default 1.0)' },
        bindMirrors: { type: 'boolean', description: 'Also pin mirrored peer node (default true)' },
      },
    },
  },
  {
    name: 'kartlab_auto_pin',
    description:
      'Automatically detect and pin all coincident anchor junctions across visible parts (or within specified ids/names/group).',
    inputSchema: {
      type: 'object',
      properties: {
        tol: { type: 'number', description: 'Coincidence tolerance in mm (default 1.0)' },
        ids: { type: 'array', items: { type: 'string' } },
        names: { type: 'array', items: { type: 'string' } },
        group: { type: 'string' },
      },
    },
  },
  {
    name: 'kartlab_unpin_nodes',
    description: 'Unbind pinned nodes for selected parts (or a single nodeIndex), or pass `all: true` to clear all pins.',
    inputSchema: {
      type: 'object',
      properties: {
        all: { type: 'boolean' },
        ids: { type: 'array', items: { type: 'string' } },
        names: { type: 'array', items: { type: 'string' } },
        group: { type: 'string' },
        nodeIndex: { type: 'integer', description: 'Unpin only this node index when a single part is targeted' },
      },
    },
  },
  {
    name: 'kartlab_join_parts',
    description:
      'Join 2+ same-profile open lines/contours with matching endpoints into one continuous contour (auto-closes if start meets end).',
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' } },
        names: { type: 'array', items: { type: 'string' } },
        name: { type: 'string', description: 'Name for the resulting contour' },
        simplifyCollinear: { type: 'boolean', description: 'Merge collinear intermediate vertices (default true)' },
      },
    },
  },
  {
    name: 'kartlab_split_contour',
    description: 'Split an open contour at an interior `nodeIndex`, or open a closed contour at `nodeIndex`.',
    inputSchema: {
      type: 'object',
      required: ['nodeIndex'],
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        nodeIndex: { type: 'integer' },
      },
    },
  },
  {
    name: 'kartlab_mirror_parts',
    description: 'Create linked symmetrical mirror twins for existing parts (0=X, 1=Y default, 2=Z).',
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' } },
        names: { type: 'array', items: { type: 'string' } },
        group: { type: 'string' },
        axis: { type: 'integer', enum: [0, 1, 2], description: 'Mirror axis (default 1 = Y)' },
        origin: COORD_SCHEMA,
      },
    },
  },
  {
    name: 'kartlab_unlink_mirror',
    description: 'Unlink symmetry between mirrored pairs so each side can be edited independently.',
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' } },
        names: { type: 'array', items: { type: 'string' } },
        group: { type: 'string' },
      },
    },
  },
  {
    name: 'kartlab_merge_mirror',
    description: 'Merge a mirrored part and its twin into one continuous contour where their endpoints meet on the symmetry plane.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        name: { type: 'string' },
        newName: { type: 'string' },
      },
    },
  },
  {
    name: 'kartlab_transform_parts',
    description:
      'Translate, rotate (around X/Y/Z or custom axis), move a single nodeIndex, or roll profile angle (rollDeg), syncing linked mirrors and pins.',
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' } },
        names: { type: 'array', items: { type: 'string' } },
        group: { type: 'string' },
        offset: COORD_SCHEMA,
        axis: { description: 'Rotation axis: "X", "Y", "Z", or [ax, ay, az]' },
        degrees: { type: 'number' },
        nodeIndex: { type: 'integer', description: 'Transform only this node index' },
        split: { type: 'boolean', description: 'Break tangent continuity when dragging a Bezier handle' },
        rollDeg: { type: 'number', description: 'Set absolute profile roll angle around tube axis (degrees)' },
      },
    },
  },
  {
    name: 'kartlab_duplicate_parts',
    description: 'Duplicate selected parts/group with a coordinate offset (default [50, 0, 0] mm), preserving internal mirror links.',
    inputSchema: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' } },
        names: { type: 'array', items: { type: 'string' } },
        group: { type: 'string' },
        offset: COORD_SCHEMA,
      },
    },
  },
  {
    name: 'kartlab_set_auto_joints',
    description: 'Enable or disable automatic joint trimming (Авто-врез) for the whole frame.',
    inputSchema: {
      type: 'object',
      required: ['enabled'],
      properties: {
        enabled: { type: 'boolean' },
        gap: { type: 'number', description: 'Joint gap in mm (default 0)' },
        caps: { type: 'boolean', description: 'Cap open ends (default false)' },
      },
    },
  },
  {
    name: 'kartlab_set_joint_rule',
    description: 'Set a global or per-joint rule (auto / mitre / butt, gap, caps), or clearAll=true to reset.',
    inputSchema: {
      type: 'object',
      properties: {
        clearAll: { type: 'boolean' },
        mode: { type: 'string', enum: ['auto', 'mitre', 'butt'] },
        gap: { type: 'number' },
        caps: { type: 'boolean' },
        ids: { type: 'array', items: { type: 'string' } },
        names: { type: 'array', items: { type: 'string' } },
      },
    },
  },
  {
    name: 'kartlab_undo',
    description: 'Undo the last edit in KartLab (Ctrl+Z).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'kartlab_redo',
    description: 'Redo the previously undone edit in KartLab (Ctrl+Y).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'kartlab_set_view',
    description: 'Change camera orientation (3D/XY/XZ/YZ), optionally select and frame a part, route, or 3D object.',
    inputSchema: {
      type: 'object',
      properties: {
        view: { type: 'string', enum: ['3D', 'XY', 'XZ', 'YZ'] },
        partId: { type: 'string' },
        partName: { type: 'string' },
        frame: { type: 'boolean', description: 'Fit model or selected element in viewport (default true)' },
      },
    },
  },
  {
    name: 'kartlab_inspect',
    description:
      'Inspect the actual built frame, 3D objects, and routes: real outer bounding boxes (overall, per group, and per object), object dimensions & world-space snap points (hub, shock eyes, shaft, master cylinder port, caliper, battery terminals), route lengths & tight-bend checks, part kinds, symmetry pairs, pinned nodes, CAD joint warnings, mid-span tube crossings, and optional point-to-point distance checks.',
    inputSchema: {
      type: 'object',
      properties: {
        measurePairs: {
          type: 'array',
          description: 'Optional list of point pairs to measure exact 3D distance (e.g. shock length, pivot gap)',
          items: {
            type: 'object',
            required: ['a', 'b'],
            properties: {
              label: { type: 'string' },
              a: COORD_SCHEMA,
              b: COORD_SCHEMA,
            },
          },
        },
      },
    },
  },
  {
    name: 'kartlab_capture_screenshot',
    description:
      'Capture a live PNG screenshot of the 3D KartLab viewport so the AI can inspect the model visually. Optionally focus/zoom on a specific part, route, or 3D object.',
    inputSchema: {
      type: 'object',
      properties: {
        view: { type: 'string', enum: ['3D', 'XY', 'XZ', 'YZ'], description: 'Optional camera view before capture' },
        partId: { type: 'string', description: 'Optional part ID to select and zoom into for close-up inspection' },
        partName: { type: 'string', description: 'Optional part name to select and zoom into for close-up inspection' },
      },
    },
  },
]

// ── MCP JSON-RPC 2.0 over stdio ──────────────────────────────────────────────
function sendRpc(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n')
}

async function handleRpc(req) {
  const { id, method, params } = req
  if (method === 'notifications/initialized' || method === 'notifications/cancelled') return

  try {
    if (method === 'initialize') {
      sendRpc({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'kartlab-mcp', version: '1.1.0' },
          instructions: SERVER_INSTRUCTIONS,
        },
      })
      return
    }
    if (method === 'ping') {
      sendRpc({ jsonrpc: '2.0', id, result: {} })
      return
    }
    if (method === 'tools/list') {
      sendRpc({ jsonrpc: '2.0', id, result: { tools: TOOLS } })
      return
    }
    if (method === 'tools/call') {
      const toolName = params?.name
      const args = params?.arguments ?? {}
      if (toolName === 'kartlab_status') {
        if (!clients.size) {
          sendRpc({
            jsonrpc: '2.0',
            id,
            result: {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(
                    { connected: false, port: PORT, hint: 'Откройте проект KartLab в браузере.' },
                    null,
                    2,
                  ),
                },
              ],
            },
          })
          return
        }
        const info = await callBrowser('status', {})
        sendRpc({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify({ connected: true, port: PORT, ...info }, null, 2) }],
          },
        })
        return
      }

      const browserMethod = String(toolName || '').replace(/^kartlab_/, '')
      const result = await callBrowser(browserMethod, args)

      if (toolName === 'kartlab_capture_screenshot' && result?.dataUrl) {
        const base64 = String(result.dataUrl).replace(/^data:image\/png;base64,/, '')
        sendRpc({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              { type: 'image', data: base64, mimeType: 'image/png' },
              {
                type: 'text',
                text: `Captured KartLab viewport (${result.width}x${result.height}, project: ${result.projectName}).`,
              },
            ],
          },
        })
        return
      }

      sendRpc({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        },
      })
      return
    }

    if (id !== undefined) {
      sendRpc({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } })
    }
  } catch (err) {
    if (id === undefined) return
    if (method === 'tools/call') {
      sendRpc({
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
        },
      })
    } else {
      sendRpc({
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
      })
    }
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity })
rl.on('line', (line) => {
  const trimmed = line.trim()
  if (!trimmed) return
  try {
    const req = JSON.parse(trimmed)
    void handleRpc(req)
  } catch (err) {
    process.stderr.write(`[kartlab-mcp] Invalid JSON-RPC line: ${err}\n`)
  }
})

rl.on('close', () => {
  server.close()
  process.exit(0)
})
