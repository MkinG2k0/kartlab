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
import { features, liveTools, validateArgs } from './features.mjs'
const VERSION = '1.4.0'
let ready = false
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
    if (!clients.delete(client)) return
    refreshTools()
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
    if (Array.isArray(msg.catalog?.objects) && msg.catalog.objects.every(o => typeof o.type === 'string' && Array.isArray(o.fields) &&
        o.fields.every(f => Array.isArray(f) && typeof f[0] === 'string' && typeof f[1] === 'string')) &&
        Array.isArray(msg.catalog.routes) && msg.catalog.routes.every(s => typeof s === 'string')) {
      client.catalog = msg.catalog
    }
    refreshTools()
    return
  }
  if (msg.id && pending.has(msg.id)) {
    const entry = pending.get(msg.id)
    if (entry.client !== client) return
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
      connectedTabs: clients.size, version: VERSION, tools: advertised.length,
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

const OBJECT_PARAMS_SCHEMA = {
  type: 'object',
  additionalProperties: { type: 'number' },
  description:
    'Dimensional & configuration parameters in mm/deg/integer counts. Supported keys per type (call kartlab_get_catalog for min/max/defaults): ' +
    'box(w,d,h); cylinder(diameter,height,innerDiameter,segments); torus(outerDiameter,tubeDiameter,radialSegments,tubularSegments); sphere(diameter,segments); cone(bottomDiameter,topDiameter,height,segments); capsule(diameter,length,segments); prism(sides,diameter,height,innerDiameter); plate(w,d,thickness,cornerRadius,holeDiameter, optional hole1Diameter/hole1X/hole1Y through slot 4; local XY from center, diameter 0 disables a slot); ' +
    'chain(centerDistance,diameterA,diameterB,length,pitch,rollerDiameter,innerWidth,plateHeight,thickness,pinDiameter); sprocket(teeth,pitch,thickness,boreDiameter,hubDiameter,hubWidth,holes,boltCircle,holeDiameter,phase); wheel(diameter,width,rimDiameter,hubDiameter,offset,bolts); shock(length,springDiameter,wireDiameter,coils,bodyDiameter,rodDiameter,eyeDiameter,eyeWidth,mounts); engine(length,width,height,shaftDiameter,shaftLength,cylinderTilt); gearbox(length,width,height,centerDistance,shaftDiameter,shaftLength); fuel_tank(length,width,height,cornerRadius,capDiameter,capHeight); steering(rackWidth,shaftLength,wheelDiameter,columnAngle,shaftDiameter); cv_joint(jointDiameter,jointLength,shaftDiameter,shaftLength,articulationDeg); seat(width,depth,backHeight,reclineDeg,thickness); pedals(pedalsCount,width,pedalHeight,baseDepth,angleDeg,masterCyl); brake(discDiameter,discThickness,boreDiameter,caliperSize,caliperAngle); battery(length,width,height,terminalHeight,holdDown); light(style,width,height,depth,mountHeight); bracket(width,height,thickness,holeDiameter,gap); a_arm(mode,reach,upperReach,armSpacing,armAngle,pivotWidth,tubeDiameter,shockOffset,withHub,hubLength,side,frameMounts,mountDepth); ' +
    'skid_plate(thickness,margin,mount,normalOffset,cornerRadius,ribStyle,ribHeight,ribPitch,w,d); rear_axle(length,shaftDiameter,sprocketPos,sprocketDiameter,sprocketTeeth,sprocketThickness,brakePos,discDiameter,discThickness,caliperSize,caliperAngle,bearingSpan,bearingAngle); rear_swingarm(length,pivotSpan,bushingInset,rearWidth,tubeSize,dropZ,bushingDiameter,bushingLength,shockOffset,extraCrossOffset,axleOffset,bearingDrop,bearingDiameter,rearClose,trussStyle,frameMounts,mountDepth); pivot_bushing(bushingDiameter,bushingLength,boltDiameter,mountStyle,mountDepth,earThickness,sleeveWall,mateStyle,mateHeight,mateWidth,mateThickness,mateOffset,mateAngle); kart_pedal(mirror,height,padWidth,padHeight,armWidth,thickness,angleDeg,offsetY,boltDiameter,boltLength,withSpring).',
  properties: {
    w: { type: 'number', description: 'Width X (box, plate, skid_plate)' },
    d: { type: 'number', description: 'Depth/Length Y (box, plate, skid_plate)' },
    h: { type: 'number', description: 'Height Z (box)' },
    diameter: { type: 'number', description: 'Outer diameter (cylinder, sphere, capsule, prism, wheel)' },
    innerDiameter: { type: 'number', description: 'Inner bore diameter; 0=solid (cylinder, prism)' },
    bottomDiameter: { type: 'number', description: 'Bottom diameter at -Z (cone)' },
    topDiameter: { type: 'number', description: 'Top diameter at +Z (cone)' },
    outerDiameter: { type: 'number', description: 'Outer ring diameter (torus)' },
    tubeDiameter: { type: 'number', description: 'Cross-section tube diameter (torus, a_arm)' },
    sides: { type: 'integer', description: 'Polygon sides 3..16 (prism)' },
    segments: { type: 'integer', description: 'Curve tessellation segments (cylinder, sphere, cone, capsule)' },
    radialSegments: { type: 'integer', description: 'Tube radial segments (torus)' },
    tubularSegments: { type: 'integer', description: 'Ring segments (torus)' },
    cornerRadius: { type: 'number', description: 'Corner fillet radius (plate, fuel_tank, skid_plate)' },
    holeDiameter: { type: 'number', description: 'Center/mounting hole diameter (plate, bracket, sprocket)' },
    length: { type: 'number', description: 'Length (capsule, chain, shock, engine, gearbox, fuel_tank, battery, rear_axle, rear_swingarm)' },
    width: { type: 'number', description: 'Width (wheel, engine, gearbox, fuel_tank, seat, pedals, battery, light, bracket)' },
    height: { type: 'number', description: 'Height (cylinder, cone, prism, engine, gearbox, fuel_tank, battery, light, bracket, kart_pedal)' },
    depth: { type: 'number', description: 'Depth X (seat, light)' },
    thickness: { type: 'number', description: 'Plate/shell/wall thickness (plate, chain, sprocket, seat, bracket, skid_plate, kart_pedal)' },
    rimDiameter: { type: 'number', description: 'Wheel rim diameter (wheel)' },
    hubDiameter: { type: 'number', description: 'Hub diameter (wheel, sprocket)' },
    offset: { type: 'number', description: 'Wheel ET offset (wheel)' },
    bolts: { type: 'integer', description: 'Wheel lug bolts count (wheel)' },
    diameterA: { type: 'number', description: 'Sprocket 1 pitch diameter mm (chain)' },
    diameterB: { type: 'number', description: 'Sprocket 2 pitch diameter mm (chain)' },
    pitch: { type: 'number', description: 'Chain roller pitch mm (chain, sprocket)' },
    teeth: { type: 'integer', description: 'Sprocket tooth count (sprocket)' },
    rollerDiameter: { type: 'number', description: 'Chain roller OD mm (chain)' },
    innerWidth: { type: 'number', description: 'Inner chain link width mm (chain)' },
    plateHeight: { type: 'number', description: 'Side link plate height mm (chain)' },
    pinDiameter: { type: 'number', description: 'Chain pin diameter mm (chain)' },
    hubWidth: { type: 'number', description: 'Sprocket hub width mm (sprocket)' },
    holes: { type: 'integer', description: 'Sprocket mounting bolt holes count (sprocket)' },
    boltCircle: { type: 'number', description: 'Sprocket bolt circle diameter mm (sprocket)' },
    phase: { type: 'number', description: 'Sprocket tooth phase angle deg (sprocket)' },
    springDiameter: { type: 'number', description: 'Coil spring OD (shock)' },
    wireDiameter: { type: 'number', description: 'Spring wire diameter (shock)' },
    coils: { type: 'integer', description: 'Spring coil count (shock)' },
    bodyDiameter: { type: 'number', description: 'Damper body OD (shock)' },
    rodDiameter: { type: 'number', description: 'Piston rod diameter (shock)' },
    eyeDiameter: { type: 'number', description: 'Eyelet OD (shock)' },
    eyeWidth: { type: 'number', description: 'Eyelet width (shock)' },
    shaftDiameter: { type: 'number', description: 'Shaft diameter (engine, gearbox, steering, cv_joint, rear_axle)' },
    shaftLength: { type: 'number', description: 'Shaft length; 0=single joint, >0=half-shaft with 2 joints for cv_joint (engine, gearbox, steering, cv_joint)' },
    cylinderTilt: { type: 'number', description: 'Engine cylinder tilt deg (engine)' },
    centerDistance: { type: 'number', description: 'Center distance mm (chain, gearbox; 0=single box for gearbox)' },
    capDiameter: { type: 'number', description: 'Filler cap diameter (fuel_tank)' },
    capHeight: { type: 'number', description: 'Filler neck height (fuel_tank)' },
    rackWidth: { type: 'number', description: 'Steering rack width (steering)' },
    wheelDiameter: { type: 'number', description: 'Steering wheel diameter (steering)' },
    columnAngle: { type: 'number', description: 'Steering column inclination deg (steering)' },
    jointDiameter: { type: 'number', description: 'CV bell OD (cv_joint)' },
    jointLength: { type: 'number', description: 'CV bell length (cv_joint)' },
    articulationDeg: { type: 'number', description: 'CV shaft articulation angle deg (cv_joint)' },
    backHeight: { type: 'number', description: 'Seat backrest height (seat)' },
    reclineDeg: { type: 'number', description: 'Seat backrest recline angle deg (seat)' },
    pedalsCount: { type: 'integer', description: '2=gas+brake, 3=gas+brake+clutch (pedals)' },
    pedalHeight: { type: 'number', description: 'Pedal arm height (pedals)' },
    baseDepth: { type: 'number', description: 'Pedal base plate depth X (pedals)' },
    angleDeg: { type: 'number', description: 'Pedal forward tilt deg (pedals, kart_pedal)' },
    masterCyl: { type: 'integer', description: '1=with master cylinder & reservoir, 0=pedals only (pedals)' },
    discDiameter: { type: 'number', description: 'Brake rotor OD (brake, rear_axle)' },
    discThickness: { type: 'number', description: 'Brake rotor thickness (brake, rear_axle)' },
    boreDiameter: { type: 'number', description: 'Center bore OD (brake, sprocket)' },
    caliperSize: { type: 'number', description: 'Brake caliper size (brake, rear_axle)' },
    caliperAngle: { type: 'number', description: 'Caliper angle around disc in XZ deg (brake, rear_axle)' },
    terminalHeight: { type: 'number', description: 'Battery post height (battery)' },
    holdDown: { type: 'integer', description: '1=with hold-down bracket, 0=none (battery)' },
    style: { type: 'integer', description: '0=round lamp, 1=rect lamp, 2=LED bar (light)' },
    mountHeight: { type: 'number', description: 'Mount bracket height (light)' },
    gap: { type: 'number', description: 'U-clevis gap Y; 0=flat ear (bracket)' },
    mode: { type: 'integer', description: '0=lower A-arm, 1=upper U-arm, 2=double wishbone (a_arm)' },
    reach: { type: 'number', description: 'Lower A-arm reach Y (a_arm)' },
    upperReach: { type: 'number', description: 'Upper arm reach Y (a_arm)' },
    armSpacing: { type: 'number', description: 'Vertical wishbone spacing Z (a_arm)' },
    armAngle: { type: 'number', description: 'Static arm elevation angle deg: 0=horizontal, >0=up, <0=down (a_arm)' },
    pivotWidth: { type: 'number', description: 'Frame pivot span X (a_arm)' },
    shockOffset: { type: 'number', description: 'Shock ear & reinforcement crossmember offset (a_arm along Y, rear_swingarm along X; 0=no ears)' },
    extraCrossOffset: { type: 'number', description: 'Optional second transverse crossbeam X offset from pivot mm; 0=none (rear_swingarm)' },
    withHub: { type: 'integer', description: '1=include knuckle+hub 4x110, 0=arms only (a_arm)' },
    hubLength: { type: 'number', description: 'Spindle / hub standoff length Y from knuckle mm (a_arm)' },
    side: { type: 'integer', description: '0=right +Y, 1=left -Y (a_arm)' },
    frameMounts: { type: 'integer', description: 'Integrated frame weld-on clevis brackets: 0=none, 1=clevis ears+bolts, 2=U-clevis with backing weld plate (a_arm, rear_swingarm)' },
    mountDepth: { type: 'number', description: 'Integrated frame clevis depth mm toward chassis tube (a_arm, rear_swingarm, pivot_bushing)' },
    mounts: { type: 'integer', description: 'Optional weld-on eye U-clevis brackets: 0=none, 1=top, 2=bottom, 3=both (shock)' },
    margin: { type: 'number', description: 'Contour offset margin mm (skid_plate)' },
    mount: { type: 'integer', description: '-1=flush under tubes, 0=centered, 1=top of tubes (skid_plate)' },
    normalOffset: { type: 'number', description: 'Extra normal offset mm (skid_plate)' },
    ribStyle: { type: 'integer', description: '0=smooth, 1=diamond tread, 2=longitudinal beads (skid_plate)' },
    ribHeight: { type: 'number', description: 'Rib height mm (skid_plate)' },
    ribPitch: { type: 'number', description: 'Rib pitch spacing mm (skid_plate)' },
    sprocketPos: { type: 'number', description: 'Sprocket Y position along axle mm (rear_axle)' },
    sprocketDiameter: { type: 'number', description: 'Sprocket OD mm (rear_axle)' },
    sprocketTeeth: { type: 'integer', description: 'Sprocket tooth count (rear_axle)' },
    sprocketThickness: { type: 'number', description: 'Sprocket thickness mm (rear_axle)' },
    brakePos: { type: 'number', description: 'Brake disc+caliper Y position along axle mm (rear_axle)' },
    bearingSpan: { type: 'number', description: 'Pillow-block bearing span Y mm; 0=none (rear_axle)' },
    bearingAngle: { type: 'number', description: 'Pillow-block angle deg: 0=bottom, 180=upside-down, +-90=side (rear_axle)' },
    pivotSpan: { type: 'number', description: 'Frame bushing pivot span Y mm before inset (rear_swingarm)' },
    bushingInset: { type: 'number', description: 'Inward Y shift in mm per bushing and its mount (rear_swingarm)' },
    rearWidth: { type: 'number', description: 'Rear axle carrier span Y mm (rear_swingarm)' },
    tubeSize: { type: 'number', description: 'Swingarm beam profile size mm (rear_swingarm)' },
    dropZ: { type: 'number', description: 'Rear beam Z drop/offset from pivot mm (rear_swingarm)' },
    axleOffset: { type: 'number', description: 'Rear axle bearing X offset from pivot mm; < length places axle forward of rear closing beam (rear_swingarm)' },
    bearingDrop: { type: 'number', description: 'Underslung axle bearing drop Z below longitudinal beams mm; 0=inline with beam (rear_swingarm)' },
    bearingDiameter: { type: 'number', description: 'Flanged axle bearing housing OD mm (rear_swingarm)' },
    rearClose: { type: 'integer', description: 'Rear closing beam style: 0=open ends, 1=straight closing beam, 2=tapered protective bumper (rear_swingarm)' },
    bushingDiameter: { type: 'number', description: 'Rubber-metal bushing OD mm (rear_swingarm, pivot_bushing)' },
    bushingLength: { type: 'number', description: 'Bushing sleeve length Y mm (rear_swingarm, pivot_bushing)' },
    boltDiameter: { type: 'number', description: 'Pivot bolt diameter mm (pivot_bushing, kart_pedal)' },
    mountStyle: { type: 'integer', description: 'Frame clevis style: 0=bushing only, 1=ears+bolt, 2=U-clevis with backing weld plate (pivot_bushing)' },
    earThickness: { type: 'number', description: 'Clevis ear plate thickness mm (pivot_bushing)' },
    sleeveWall: { type: 'number', description: 'Steel outer housing cylinder wall thickness mm around bushing (pivot_bushing)' },
    mateStyle: { type: 'integer', description: 'Mating mount style: 0=none, 1=vertical steel mount plate, 2=horizontal radial plate (pivot_bushing)' },
    mateHeight: { type: 'number', description: 'Mating vertical mount height (or horizontal plate reach) mm (pivot_bushing)' },
    mateWidth: { type: 'number', description: 'Mating mount width Y mm (pivot_bushing)' },
    mateThickness: { type: 'number', description: 'Mating mount metal thickness mm (pivot_bushing)' },
    mateOffset: { type: 'number', description: 'Mating mount radial offset from outer steel cylinder mm; adds gusset ribs when > 0 (pivot_bushing)' },
    mateAngle: { type: 'number', description: 'Mating mount rotation angle around Y hinge axis deg (pivot_bushing)' },
    trussStyle: { type: 'integer', description: '0=flat closed tubular swingarm, 1=reinforced truss with lower brace (rear_swingarm)' },
    mirror: { type: 'integer', description: '0=right-hand (throttle), 1=left-hand mirrored across Y (brake) (kart_pedal)' },
    padWidth: { type: 'number', description: 'Perforated footpad width Y mm (kart_pedal)' },
    padHeight: { type: 'number', description: 'Perforated footpad height Z mm (kart_pedal)' },
    armWidth: { type: 'number', description: 'Pedal steel arm width mm (kart_pedal)' },
    offsetY: { type: 'number', description: 'Lateral footpad offset Y from arm mm (kart_pedal)' },
    boltLength: { type: 'number', description: 'Horizontal pivot bolt length Y mm (kart_pedal)' },
    withSpring: { type: 'integer', description: '1=include torsion return spring on pivot bolt, 0=none (kart_pedal)' },
  },
}

const SERVER_INSTRUCTIONS = [
  'KartLab 3D Tube Frame CAD conventions (millimeters):',
  '- Coordinate system: X = longitudinal (-X front, +X rear), Y = lateral (0 = symmetry centerline), Z = vertical up (Z = 0 = ground plane).',
  '- LOGICAL DECOMPOSITION & CONTOUR-FIRST RULE: Never fragment continuous multi-segment frames or loops into separate straight `line` segments. Build every continuous same-profile chain as a single `contour` (with `closed: true` for closed perimeters like main bottom loop or rear swingarm loop, and `closed: false` for open multi-bend rails like upper side rails, rear portal/bulkhead, roll hoop, shock tower arch, A-arm V-contours, and lower axle trusses). Reserve `line` strictly for isolated straight crossmembers, vertical risers, single struts, axles, tie rods, and shocks.',
  '- SYMMETRY-FIRST RULE: Use `mirrorAxis: 1` (`mirrorOrigin: [0, 0, 0]`) for symmetric left/right lines, contours, and Beziers instead of duplicating coordinates manually; use `kartlab_mirror_parts` / `kartlab_merge_mirror` when editing existing parts.',
  '- PINNING, OBJECT NODE LINKS & AUTO-JOINTS: Always pass `autoPin: true` and `autoJoints: true` in `kartlab_batch_add` (or call `kartlab_auto_pin` / `kartlab_link_objects` and `kartlab_set_auto_joints`). `kartlab_auto_pin` binds coincident tube anchors AND mates compatible object nodes (wheels <-> A-arms/rear_axle, shocks <-> A-arms/rear_swingarm/brackets, rear_swingarm bushings <-> frame crossbars) so assemblies move together cleanly.',
  '- CURVES & ROLL: Use `kartlab_add_bezier` (or `kind: "bezier"`) and contour `knots` / `smoothIndices` for smooth bent tubes, and `rollDeg` to rotate rectangular profiles.',
  '- OBJECTS, PRIMITIVES & FLEXIBLE ROUTES: Before adding or configuring 3D objects/primitives (`kartlab_add_object`, `kartlab_update_object`) or flexible hoses/wires/cables (`route` on contours/beziers), call `kartlab_get_catalog` to inspect exact `params` keys, bounds, defaults, `orientation` (`-X` front, `+X` rear), and `route` presets. Key mechanical assemblies include `skid_plate` (pass `sourcePartIds`/`sourcePartNames` to fill frame cavities with optional ribbing), `rear_axle` (live axle with movable/resizable sprocket, disc+caliper & rotatable `bearingAngle`), `rear_swingarm` (closed tubular rear suspension on frame bushings with shock-level reinforcement crossmember, underslung axle bearings `axleOffset`/`bearingDrop`/`bearingDiameter`, rear closing beam/bumper `rearClose`, and slope-aligned hangers), `pivot_bushing` (standalone rubber-metal hinge bushing with frame clevis & mating mount), and `kart_pedal` (standalone throttle/brake go-kart pedal with `mirror` 0/1, return spring, adjustment holes & perforated footpad). Use `kartlab_inspect` to inspect `orientation`, `snapPoints`, and `objectLinks`.',
  '- REUSABLE OBJECTS: For assemblies that repeat across projects, call kartlab_list_custom_objects first. Reuse an existing customId, or use kartlab_create_custom_object with local geometry or selection from an active project. Add instances with kartlab_add_object type: custom and customId. Use kartlab_update_object for per-instance params and kartlab_update_custom_object for shared geometry and parameter definitions.',
  '- DISCOVERY: kartlab_capabilities lists all available commands and types. Use kartlab_get_catalog with types and snapPoints:true for local node labels and parameter limits. kartlab_list_templates lists built-in starter projects.',
  '- DRIVETRAIN: use sprocket and chain objects. kartlab_bind_drive mounts a sprocket on gearbox or engine and mates either chain center independently to a sprocket or the integral rear_axle sprocket. kartlab_get_drive reports ratio, pitch, length, slack and alignment. A chain length of 0 selects an even link count automatically.',
  '- EDIT: kartlab_fillet_corner rounds corners, kartlab_edit_path edits knots, kartlab_bind_endpoint attaches steering rods or brake hoses. Use kartlab_set_workspace for grid and selection, kartlab_set_visibility and kartlab_edit_group for organization. kartlab_apply_geometry requires a fresh get_project id and date.',
  '- INSPECTION: kartlab_set_section, kartlab_set_kinematics, kartlab_set_timeline and kartlab_get_inspection control non-destructive CAD previews. kartlab_get_front_clearance checks sampled front tyre / frame / steering envelope gaps without changing the model. kartlab_get_report returns cut lists and routes. kartlab_export initiates browser downloads when requested.',
  '- VERIFY: Run `kartlab_inspect` and `kartlab_capture_screenshot` after building.',
].join('\n')

const LINK_NODE = {type:'object', required:['kind','id','node'], properties:{
  kind:{type:'string',enum:['object','part']}, id:{type:'string'}, node:{type:['string','integer']},
  snapId:{type:'string',description:'Stable custom-point identity returned by get_project; retain when replacing links.'},
}}
const TOOLS = [
  ...features,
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
    description: 'Create a new empty project or a copy of a template from kartlab_list_templates and open it in the 3D Editor immediately.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', description: 'Project name' },
        templateId: { type: 'string' },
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
    name: 'kartlab_apply_geometry',
    description: 'Atomically update existing geometry in one undo step. Supply projectId and date from get_project, updates [{id,pos?,rot?,params?} or {id,pts}] and optionally the complete links array. Supply all affected peers.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId: { type: 'string' },
        date: { type: 'number' },
        updates: { type: 'array', items: { type: 'object', properties: {
          id: { type: 'string' }, pos: COORD_SCHEMA, rot: COORD_SCHEMA,
          params: { type: 'object' }, pts: { type: 'array', items: COORD_SCHEMA },
        }, required: ['id'] } },
        links: { type: 'array', description: 'Full replacement including unchanged links. Each endpoint has kind, id, node (label or zero-based part index or mid).', items: { type: 'object', required:['id','a','b'], properties:{
          id:{type:'string'}, a: LINK_NODE, b: LINK_NODE,
        } } },
      },
      required: ['projectId', 'date', 'updates'],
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
      'Get the material & cutting list report, the approximate 6 m stock estimate by profile (bars6m and totalBars6m include reserve, for fitting blanks only; see stock6m for overlength and kerf), plus flexible routes summary.',
    inputSchema: {
      type: 'object',
      properties: {
        wastePct: { type: 'number', description: 'Waste allowance percentage (default 10)' },
        cutPlanningMode: { type: 'string', enum: ['authored', 'suggested'], description: 'Saved joints as in STEP, or auto proposal from visible parts (default)' },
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
        route: { type: 'string', enum: ['brake_hose', 'wire', 'harness', 'fuel_hose', 'coolant_hose', 'cable'] },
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
      'Get the full schema catalog of configurable 3D primitives, kart assembly objects (defaults, local orientation front/up/summary, params keys, min/max bounds, units, hints), and flexible Bezier route presets (wires, brake hoses, cables, coolant/fuel hoses). Call this before kartlab_add_object when setting custom params or rotations.',
    inputSchema: { type: 'object', properties: {
      types: { type: 'array', items:{type:'string'}, description:'Filter by type or route kind (e.g. chain, sprocket, gearbox, rear_axle).' },
      snapPoints: { type:'boolean', description:'Include snap labels and offsets at default dimensions, before rotation.' },
      summary: { type:'boolean', description:'Return type names and labels only.' },
    } },
  },
  {
    name: 'kartlab_add_object',
    description:
      'Add a configurable primitive or assembly from kartlab_get_catalog. For library templates, pass type custom and customId. Omitted custom params inherit template defaults. Use endpoints for shock or chain, sourcePartIds/sourcePartNames for skid_plate, or linkTo to snap and link.',
    inputSchema: {
      type: 'object',
      required: ['type'],
      properties: {
        customId: { type: 'string', description: 'Shared template ID from kartlab_list_custom_objects, required for type custom.' },
        type: {
          type: 'string',
          enum: [
            'custom',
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
            'chain',
            'sprocket',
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
            'a_arm',
            'skid_plate',
            'rear_axle',
            'rear_swingarm',
            'pivot_bushing',
            'kart_pedal',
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
        endpoints: {
          type: 'array',
          items: COORD_SCHEMA,
          minItems: 2,
          maxItems: 2,
          description: 'Two shock eye coordinates or two chain center coordinates [[x,y,z],[x,y,z]]',
        },
        params: OBJECT_PARAMS_SCHEMA,
        color: { type: 'string', description: 'Hex color like #ffbe18' },
        opacity: { type: 'number', description: 'Opacity 0.05..1 (default 1)' },
        group: { type: 'string', description: 'Group name or ID' },
        sourcePartIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'For skid_plate: part IDs whose enclosed cavity/contours drive the plate perimeter',
        },
        sourcePartNames: {
          type: 'array',
          items: { type: 'string' },
          description: 'For skid_plate: part names whose enclosed cavity/contours drive the plate perimeter',
        },
        linkTo: {
          type: 'object',
          description: 'Optional snap & link target when adding an object (e.g. wheel->a_arm, rear_swingarm->frame part)',
          properties: {
            kind: { type: 'string', enum: ['object', 'part'] },
            id: { type: 'string', description: 'Target object or part ID' },
            name: { type: 'string', description: 'Target object or part name' },
            fromNode: { type: 'string', description: 'Snap point label on new object (optional; auto-matched if omitted)' },
            toNode: {
              type: ['string', 'integer'],
              description: 'Snap point label on target object, or "mid" / anchor index on target part',
            },
            snap: { type: 'boolean', description: 'Translate new object onto target node (default true)' },
          },
        },
        mirrorAxis: { type: 'integer', enum: [0, 1, 2] },
        mirrorOrigin: COORD_SCHEMA,
      },
    },
  },
  {
    name: 'kartlab_update_object',
    description:
      'Update an existing primitive/object by id or targetName (name, pos, rot, params, color, opacity, group, hidden, sourcePartIds, sourcePartNames). Automatically syncs linked mirrors and coupled object-node links.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        targetName: { type: 'string' },
        inheritParams: { type: 'array', items: { type: 'string' }, description: 'Custom instance parameter keys to reset to the shared template defaults.' },
        name: { type: 'string' },
        pos: COORD_SCHEMA,
        rot: {
          type: 'array',
          items: { type: 'number' },
          minItems: 3,
          maxItems: 3,
        },
        endpoints: {
          type: 'array',
          items: COORD_SCHEMA,
          minItems: 2,
          maxItems: 2,
          description: 'Two shock eye coordinates or two chain center coordinates [[x,y,z],[x,y,z]]',
        },
        params: OBJECT_PARAMS_SCHEMA,
        color: { type: 'string' },
        opacity: { type: ['number', 'null'] },
        group: { type: 'string' },
        hidden: { type: 'boolean' },
        sourcePartIds: {
          type: 'array',
          items: { type: 'string' },
        },
        sourcePartNames: {
          type: 'array',
          items: { type: 'string' },
        },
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
      'Automatically detect and pin coincident tube anchor junctions AND link compatible object/frame mating nodes (wheels <-> A-arms/axle, shocks <-> suspension, rear_swingarm <-> frame) across the project or specified items.',
    inputSchema: {
      type: 'object',
      properties: {
        tol: { type: 'number', description: 'Tube node coincidence tolerance in mm (default 1.0)' },
        objectTol: { type: 'number', description: 'Object snap-node proximity tolerance in mm (default 60)' },
        ids: { type: 'array', items: { type: 'string' } },
        names: { type: 'array', items: { type: 'string' } },
        group: { type: 'string' },
      },
    },
  },
  {
    name: 'kartlab_unpin_nodes',
    description: 'Unbind pinned tube nodes and object node links for selected items (or a single nodeIndex), or pass `all: true` to clear all.',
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
    name: 'kartlab_link_objects',
    description:
      'Snap and permanently link a 3D object snap point to another 3D object snap point or frame part node/midpoint ("mid") so coupled parts move together dynamically.',
    inputSchema: {
      type: 'object',
      properties: {
        sourceId: { type: 'string', description: 'Source object ID to link (and snap)' },
        sourceName: { type: 'string', description: 'Source object name' },
        sourceNode: { type: 'string', description: 'Optional snap point label on source object (auto-matched if omitted)' },
        targetKind: { type: 'string', enum: ['object', 'part'], description: 'Target kind (auto-detected if omitted)' },
        targetId: { type: 'string', description: 'Target object or frame part ID' },
        targetName: { type: 'string', description: 'Target object or frame part name' },
        targetNode: {
          type: ['string', 'integer'],
          description: 'Optional snap point label on target object, or "mid" / anchor index on target part',
        },
        snap: { type: 'boolean', description: 'Translate source object onto target node (default true)' },
        bindMirrors: { type: 'boolean', description: 'Also link symmetric mirror peers when both exist (default true)' },
      },
    },
  },
  {
    name: 'kartlab_unlink_objects',
    description: 'Remove persistent object node links by `linkId`, by `ids`/`names`/`group`, or pass `all: true`.',
    inputSchema: {
      type: 'object',
      properties: {
        linkId: { type: 'string' },
        all: { type: 'boolean' },
        ids: { type: 'array', items: { type: 'string' } },
        names: { type: 'array', items: { type: 'string' } },
        group: { type: 'string' },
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
      'Inspect the actual built frame, 3D objects, and routes: real outer bounding boxes (overall, per group, and per object), object dimensions, transformed worldFront/worldUp orientation vectors, world-space snap points, persistent objectLinks, route lengths & tight-bend checks, part kinds, symmetry pairs, pinned nodes, CAD joint warnings, mid-span tube crossings, and optional point-to-point distance checks.',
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
    name: 'kartlab_get_front_clearance',
    description: 'Read-only sampled front tyre clearance against frame tubes, linked tie rods and linked spherical outer-joint proxies. Returns minimum envelope estimate, IDs, sampled poses and exclusions. Inner rim profile is NOT checked; geometric steer is not steering rack motion or physical validation.',
    inputSchema: {
      type: 'object',
      properties: {
        minBumpMm: { type: 'number', minimum: -120, maximum: 160, default: 0 },
        maxBumpMm: { type: 'number', minimum: -120, maximum: 160, default: 75 },
        maxSteerDeg: { type: 'number', minimum: 0, maximum: 65, default: 40 },
        wheelIds: { type: 'array', items: { type: 'string' }, description: 'Optional exact IDs of the linked front wheels to check.' },
      },
    },
  },
  {
    name: 'kartlab_set_kinematics',
    description:
      'Enable, configure, or reset non-destructive suspension kinematics inspection (front left/right bump, rear swingarm Z bump) and return telemetry plus all moved/rotated rigid-body assemblies.',
    inputSchema: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean', description: 'Enable/disable kinematics mode (default true; false resets offsets to 0)' },
        frontLeft: { type: 'number', description: 'Front left wheel bump in mm' },
        frontRight: { type: 'number', description: 'Front right wheel bump in mm' },
        rearLeft: { type: 'number', description: 'Rear left wheel bump in mm' },
        rearRight: { type: 'number', description: 'Rear right wheel bump in mm' },
        rearSwingarm: { type: 'number', description: 'Rear swingarm Z bump in mm (sets both rearLeft and rearRight)' },
        linkFront: { type: 'boolean', description: 'Link front left & right wheels together' },
        linkRear: { type: 'boolean', description: 'Link rear left & right wheels together' },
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
let advertised = TOOLS
function refreshTools() {
  const next = liveTools(TOOLS, activeClient()?.catalog)
  if (JSON.stringify(advertised) === JSON.stringify(next)) return
  advertised = next
  if (ready) sendRpc({jsonrpc:'2.0', method:'notifications/tools/list_changed'})
}

function sendRpc(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n')
}

async function handleRpc(req) {
  const { id, method, params } = req
  if (method === 'notifications/cancelled') return

  try {
    if (method === 'initialize') {
      sendRpc({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: { listChanged: true } },
          serverInfo: { name: 'kartlab-mcp', version: VERSION },
          instructions: SERVER_INSTRUCTIONS,
        },
      })
      return
    }
    if (method === 'notifications/initialized') {
      ready = true
      return
    }
    if (method === 'ping') {
      sendRpc({ jsonrpc: '2.0', id, result: {} })
      return
    }
    if (method === 'tools/list') {
      sendRpc({ jsonrpc: '2.0', id, result: { tools: advertised } })
      return
    }
    if (method === 'tools/call') {
      const toolName = params?.name
      const args = params?.arguments ?? {}
      const selected = advertised.find(t => t.name === toolName)
      if (!selected) throw Error('Неизвестный инструмент KartLab: ' + toolName)
      if (features.some(t => t.name === toolName)) validateArgs(selected.inputSchema, args)
      const meta = {version:VERSION, toolCount:advertised.length, catalogSource:activeClient()?.catalog?'editor':'bundled'}
      if (toolName === 'kartlab_capabilities') {
        const query = args.search?.toLowerCase() || ''
        const matching = advertised.filter(t => (t.name+' '+t.description).toLowerCase().includes(query))
        const data = {...meta, connected:!!clients.size,
          tools: args.details ? matching : matching.map(t=>t.name),
          objects: advertised.find(t=>t.name==='kartlab_add_object').inputSchema.properties.type.enum,
          routes: advertised.find(t=>t.name==='kartlab_add_contour').inputSchema.properties.route.enum}
        sendRpc({jsonrpc:'2.0', id, result:{content:[{type:'text',text:JSON.stringify(data)}]}})
        return
      }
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
                    { connected: false, port: PORT, ...meta, hint: 'Откройте проект KartLab в браузере.' },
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
            content: [{ type: 'text', text: JSON.stringify({ connected: true, port: PORT, ...meta, ...info }, null, 2) }],
          },
        })
        return
      }

      const browserMethod = String(toolName || '').replace(/^kartlab_/, '')
      const result = await callBrowser(browserMethod, args, browserMethod === 'export' ? 180000 : 15000)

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
