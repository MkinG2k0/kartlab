// Scope selectors are shared with the original project commands.
const text = { type: 'string' }
const flag = { type: 'boolean' }
const number = { type: 'number' }
const strings = { type: 'array', items: text }
const index = { type: 'integer', minimum: 0 }
const choice = (...values) => ({ type: 'string', enum: values })
const selector = { ids: strings, names: strings, group: text }
const target = { id: text, name: text }
const axis = { type: 'integer', enum: [0, 1, 2] }
const angle = { type: 'number', minimum: -85, maximum: 85 }
const nullableId = { type: ['string', 'null'], description: 'Object ID. null disconnects this mount only.' }
const tool = (name, description, properties = {}, required = []) => ({
  name: 'kartlab_' + name, description,
  inputSchema: { type: 'object', properties, additionalProperties: false, ...(required.length ? { required } : {}) },
})

const definition = {
  type: 'object',
  description: 'Custom template in local millimeters/degrees. See get_custom_object for an existing example. On update, supplied arrays replace their previous values; keep stable IDs for existing components.',
  properties: {
    name: text,
    shortDesc: text,
    defaultColor: { type: 'string', description: 'Hex color, e.g. #ffbe18.' },
    items: { type: 'array', items: { type: 'object' }, description: 'Built-in objects: id, name, type, pos [X,Y,Z], rot [X,Y,Z], params, color (hex or accent), optional hidden/opacity.' },
    parts: { type: 'array', items: { type: 'object' }, description: 'Tubes and contours: id, name, pts [[X,Y,Z],...], round, w, h, t, color, optional closed/knots/up.' },
    paramDefs: { type: 'array', items: { type: 'object' }, description: 'key, label, kind (number/toggle/choice), defaultValue, min, max; optional unit, step, integer, hint, options [{value,label}]. Toggle values are 0 and 1.' },
    bindings: { type: 'array', items: { type: 'object' }, description: 'id, paramKey, targetKind (item/part/snapPoint), targetId, targetProp. Use posX/Y/Z, rotX/Y/Z, param:<built-in key>, partW/H/T, allPtsX/Y/Z, pt:<index>:x/y/z, or visible. mode set uses val*scale+offset; delta adds (val-default)*scale+offset to the base; expr uses a safe formula with parameter keys and val. Visibility modes truthy/falsy/equals.' },
    snapPoints: { type: 'array', items: { type: 'object' }, description: 'id, label, pos [X,Y,Z]. Keep attachment labels stable for existing project links.' },
    autoJoints: flag,
    groups: { type: 'object', additionalProperties: text, description: 'Local group IDs mapped to names.' },
    joints: { type: 'array', items: { type: 'object' }, description: 'Local tube joint rules using part IDs, mode, gap and caps.' },
    pins: { type: 'array', items: { type: 'object' }, description: 'Local coincident tube anchors, with nodes referencing part IDs and indices.' },
    links: { type: 'array', items: { type: 'object' }, description: 'Internal links with id, a and b endpoints referencing local part/object IDs and nodes.' },
  },
}

export const features = [
  tool('capabilities', 'Discover all KartLab commands, object types, route types and connection status. Filter by name/description with search. Set details for full schemas.', { search: text, details: flag }),
  tool('list_templates', 'List built-in kart templates. Pass templateId to create_project to open a new copy.'),
  tool('list_custom_objects', 'List your reusable object templates and their instances across saved projects. Available on Home and in the editor.'),
  tool('get_custom_object', 'Read a shared definition, its revision date and project usage. Use this before editing a template.', { id: text }, ['id']),
  tool('create_custom_object', 'Create one reusable parametric template from local geometry or capture tubes/built-in objects from the active project. Then add_object with type custom and its customId in any project. Preview validates and returns a definition without saving.', {
    definition,
    selection: { type: 'object', properties: { ids: strings, group: text }, description: 'Optional source IDs or group in the active project. Geometry is recentered for reuse.' },
    preview: flag,
  }, ['definition']),
  tool('update_custom_object', 'Edit the shared definition for all instances in all projects. Omitted fields stay as saved. Use the date returned by get_custom_object; preview validates without saving.', { id: text, date: number, definition, preview: flag }, ['id', 'date', 'definition']),
  tool('get_inspection', 'Read CAD inspection state, clipping plane, model bounds, suspension telemetry, timeline track, speed, time, bookmarks and markers.'),
  tool('set_section', 'Configure a CAD section in world mm and degrees. Defaults to enabled. Use enabled:false to remove clipping or reset:true for defaults.', {
    enabled: flag, reset: flag, axis: choice('X','Y','Z'), offset: number, angleA: angle, angleB: angle,
    flip: flag, showPlane: flag, showContours: flag,
  }),
  tool('set_timeline', 'Control the actual CAD inspection timeline. Position is a fraction of a cycle. Seek or change track pauses unless playing:true. close:true closes inspection and restores the design pose.', {
    mode: choice('section','kinematics'), track: choice('wave','bump','diagonal','roll'), playing: flag,
    speed:{ type:'number', enum:[0.25,0.5,1,2] }, position:{type:'number',minimum:0,maximum:1},
    bookmark: choice('add','remove'), close:flag,
  }),
  tool('get_drive', 'Read chain centers and mates, sprocket and shaft IDs, nominal pitch, tooth counts, ratio, taut length, modeled length, link count, sag and warnings. Optional inspection pose.', { ...target, inspectionPose: flag }),
  tool('bind_drive', 'Bind a sprocket id to shaftId (gearbox output or engine) or a chain id to firstId and/or secondId (sprocket or rear_axle). Unspecified mates stay unchanged. Set a mate to null to release it. Set preview:true to compute without saving.', {
    id:text, shaftId:nullableId, firstId:nullableId, secondId:nullableId, preview:flag,
  }, ['id']),
  tool('bind_endpoint', 'Bind an end of a steering rod or brake hose to an exact steering/hydraulic object snap point. Use inspect or get_catalog for labels. null objectId releases the specified end.', {
    partId:text, end:choice('start','end'), objectId:nullableId, node:text,
  }, ['partId','end','objectId']),
  tool('fillet_corner', 'Round, chamfer, or clip the sharp tip of a contour corner (or two tubes at a common endpoint). mode: fillet (default, uses radius), chamfer (straight bridge across corner, uses distance), cut (plane cutoff of sharp miter tip, uses depth and optional cap/clear). Omit the size parameter to query limits.', {
    ...target, nodeIndex:index, peerId:text, mode:choice('fillet','chamfer','cut'),
    radius:{type:'number',exclusiveMinimum:0}, distance:{type:'number',exclusiveMinimum:0},
    depth:{type:'number',exclusiveMinimum:0}, cap:flag, clear:flag,
  }, ['nodeIndex']),
  tool('edit_path', 'Edit a contour knot by zero-based nodeIndex. insert splits the following segment at its midpoint, preserving Bezier geometry. remove deletes the knot. smooth and corner edit handles.', {
    ...target, nodeIndex:index, action:choice('insert','remove','smooth','corner'),
  }, ['nodeIndex','action']),
  tool('set_visibility', 'Show or hide a selection of parts and objects. Supply ids, names, group or all:true.', { ...selector, all:flag, visible:flag }, ['visible']),
  tool('edit_group', 'Rename a group or dissolve it without deleting its members. Use create_group to group items, or update_object/update_part with group to move items.', {
    group:text, action:choice('rename','dissolve'), name:text,
  }, ['group','action']),
  tool('set_workspace', 'Read or change working plane, grid height and step (mm), snapping, guide lines, symmetry and current selection. selection is an array of IDs, [] clears it. Empty input reads state.', {
    plane:choice('XY','XZ','YZ'), height:number, step:{type:'number',minimum:0.001,maximum:100000},
    grid:flag, snap:flag, lines:flag, symmetry:flag, mirrorAxis:axis,
    mirrorOrigin:{type:'array',items:number,minItems:3,maxItems:3}, selection:strings,
  }),
  tool('export', 'Start a local browser download. json backs up the whole project, step/glb/stl export visible geometry, csv/txt export the material report. Returns the requested filename, not a local filesystem path.', {
    format:choice('json','step','glb','stl','csv','txt'), wastePct:{type:'number',minimum:0,maximum:100},
    cutPlanningMode:{...choice('authored','suggested'),description:'CSV/TXT only: saved joints as in STEP, or auto proposal from visible parts (default)'},
  }, ['format']),
]

// On reconnect, derive the advertised types and field names from the editor.
// Offline clients retain the bundled schemas until a browser sends its catalog.
export function liveTools(base, catalog) {
  if (!catalog?.objects?.length || !catalog.routes?.length) return base
  const tools=structuredClone(base)
  const fields = {}
  for(const entry of catalog.objects){
    for(const [key,label,integer] of entry.fields){
      const f=fields[key] ??= {type:'integer',description:''}
      if(!integer) f.type='number'
      f.description+=(f.description?', ':'')+entry.type+': '+label
    }
  }
  for(const t of tools){
    const p=t.inputSchema.properties
    if(t.name==='kartlab_add_object')p.type.enum=catalog.objects.map(o=>o.type)
    if(t.name==='kartlab_add_object'||t.name==='kartlab_update_object'){
      p.params.properties=fields
      p.params.description='Object-specific parameters in mm, degrees or counts. Use kartlab_get_catalog with types for bounds, defaults and local snap points.'
    }
    const route=p.route??p.items?.items?.properties?.route
    if(route)route.enum=[...catalog.routes,...(route.enum.includes(null)?[null]:[])]
  }
  return tools
}

export function validateArgs(schema,args) {
  if(!args || typeof args!=='object' || Array.isArray(args))throw Error('Ожидается объект параметров')
  for(const key of schema.required??[])if(!(key in args))throw Error('Укажите '+key)
  for(const [key,value] of Object.entries(args)){
    const field=schema.properties[key]
    if(!Object.hasOwn(schema.properties,key))throw Error('Неизвестный параметр '+key)
    const validTypes=[field.type].flat()
    const matches=validTypes.some(t=>t==='null'?value===null:t==='object'?value!==null&&typeof value==='object'&&!Array.isArray(value):t==='integer'?Number.isInteger(value):
      t==='number'?typeof value==='number'&&Number.isFinite(value):
      t==='array'?Array.isArray(value)&&value.every(v=>field.items.type==='number'?typeof v==='number'&&Number.isFinite(v):typeof v===field.items.type)&&
      !(value.length<field.minItems||value.length>field.maxItems):typeof value===t)
    if(!matches || (field.enum&&!field.enum.includes(value)) ||
      (typeof value==='number'&&(value<field.minimum || value>field.maximum || value<=field.exclusiveMinimum)))
      throw Error('Недопустимый параметр '+key)
  }
}
