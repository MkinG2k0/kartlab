import { centers, chainPath } from './drive'
import { chainEnds, driveTarget, sprocketNode, syncDrive, wheelPitch } from './driveLinks'
import { addObjectLink, removeObjectNodeLinks, snapNodeRole } from './objectLinks'
import { objectBasis, objectSnapPoints, validateObjectParams } from './sceneObjects'
import { insertKnot, smoothKnot } from './pen'
import { syncAll, validPart, type Project, type Part, type SceneObject, type ObjectLink, type ObjectLinkNode } from './model'

type Args = Record<string,unknown>
const wheels = ['rear_axle','sprocket']
const shafts = ['gearbox','engine']

export function driveInfo(objects: SceneObject[],links: ObjectLink[] = [],id?:string) {
  const byId = new Map(objects.map(o=>[o.id,o]))
  const chains = objects.filter(o=>o.type==='chain' && (!id||o.id===id)).map(o=>{
    const params=o.params
    const path=chainPath(params)
    const points=chainEnds(o)
    const direction=points[1].clone().sub(points[0])
    const warnings:string[]=[]
    const ends=centers.map((label,i)=>{
      const target=driveTarget(links,o.id,label)
      const obj=target && byId.get(target.id)
      const teeth=obj?.params.teeth ?? obj?.params.sprocketTeeth
      if(obj){
        if(Math.abs(wheelPitch(obj)-params.pitch)>0.01) warnings.push(label+' — шаг звезды отличается от шага цепи')
        if(Math.abs(objectBasis(obj)[1].dot(direction))>0.1)warnings.push(label+' — смещение плоскости венца')
        if((obj.params.sprocketThickness??obj.params.thickness)>=params.innerWidth)warnings.push(label+' — проверьте ширину венца')
      }
      return {label, point:points[i].toArray(),diameterMm:i?params.diameterB:params.diameterA,
        targetId:obj?.id??null,targetName:obj?.name,teeth}
    })
    if(path.target<path.minimum-0.01)warnings.push('Заданная длина меньше натянутого контура')
    if(path.target>path.length+0.01)warnings.push('Превышен предел провисания')
    const [a,b]=ends.map(end=>end.teeth)
    return {id:o.id,name:o.name,ends,ratio:a&&b?b/a:null,centerDistanceMm:params.centerDistance,
      pitchMm:params.pitch,automatic:params.length===0,targetMm:path.target,tautMm:path.minimum,
      lengthMm:path.length,linkCount:path.count,sagMm:path.sag,warnings}
  })
  const sprockets=objects.filter(o=>wheels.includes(o.type)&&(!id||o.id===id||chains.some(c=>c.ends.some(e=>e.targetId===o.id)))).map(o=>{
    const shaft=objects.find(s=>shafts.includes(s.type)&&links.some(l=>
      (l.a.id===o.id&&l.b.id===s.id)||(l.b.id===o.id&&l.a.id===s.id)))
    return {id:o.id,name:o.name,type:o.type,teeth:o.params.teeth??o.params.sprocketTeeth,pitchMm:wheelPitch(o),
      shaftId:shaft?.id??null,shaftName:shaft?.name, warnings:o.type==='sprocket'&&shaft&&shaft.params.shaftDiameter!==o.params.boreDiameter?
      ['Посадочный диаметр отличается от диаметра вала']:[]}
  })
  if(id && !chains.length && !sprockets.length)throw Error('Цепь или звезда не найдена')
  return {chains,sprockets}
}

export function bindDrive(p:Project,args:Args){
  const objects=p.objects??[]
  const item=objects.find(o=>o.id===args.id)
  if(!item||!['chain','sprocket'].includes(item.type))throw Error('Укажите id цепи или отдельной звезды')
  let links=p.links??[]
  if(item.type==='sprocket'){
    if(!('shaftId' in args)||'firstId' in args||'secondId' in args)throw Error('Для звезды укажите shaftId')
    links=links.filter(({a,b})=>{
      const other=a.id===item.id?b.id:b.id===item.id?a.id:null
      return !other || !objects.some(o=>o.id===other&&shafts.includes(o.type))
    })
    if(args.shaftId!==null){
      const shaft=objects.find(o=>o.id===args.shaftId&&shafts.includes(o.type))
      if(!shaft)throw Error('Укажите вариатор или двигатель')
      links=addObjectLink(links,sprocketNode(item),{kind:'object',id:shaft.id,node:shaft.type==='engine'?'Вал':'Посадка звезды'})
    }
  } else {
    if('shaftId' in args||!('firstId' in args||'secondId' in args))throw Error('Укажите firstId или secondId')
    const ids=['firstId','secondId'].map((key,i)=>key in args?args[key]:driveTarget(links,item.id,centers[i])?.id)
    if(ids[0]&&ids[0]===ids[1])throw Error('Нужны две разные звезды')
    for(const node of centers)links=removeObjectNodeLinks(links,item.id,node)
    ids.forEach((id,i)=>{
      if(id==null)return
      const wheel=objects.find(o=>o.id===id&&wheels.includes(o.type))
      if(!wheel)throw Error('Звезда или задний вал не найдены')
      links=addObjectLink(links,{kind:'object',id:item.id,node:centers[i]},sprocketNode(wheel))
    })
  }
  const fitted=syncDrive(objects,links)
  for(const o of fitted){
    if(o.type!=='chain')continue
    const err=validateObjectParams(o.type,o.params)
    if(err)throw Error(err)
  }
  return {objects:fitted,links}
}

export function bindEndpoint(p:Project,args:Args){
  const part=p.parts.find(t=>t.id===args.partId)
  if(!part||part.closed)throw Error('Нужна незамкнутая тяга или магистраль')
  const index=args.end==='start'?0:part.pts.length-1
  const from:ObjectLinkNode={kind:'part',id:part.id,node:index}
  const keep=(n:ObjectLinkNode)=>n.kind!=='part'||n.id!==part.id||n.node!==index
  const links=(p.links??[]).filter(l=>keep(l.a)&&keep(l.b))
  if(args.objectId===null)return links
  const obj=p.objects?.find(o=>o.id===args.objectId)
  if(!obj||typeof args.node!=='string'||!objectSnapPoints(obj).some(s=>s.label===args.node))throw Error('Узел не найден')
  const role=snapNodeRole(obj.type,args.node)
  if(role!==(part.route==='brake_hose'?'hydraulic':'steering') || (part.route && part.route!=='brake_hose'))
    throw Error('Несовместимый узел рулевой тяги или тормозного шланга')
  return addObjectLink(links,from,{kind:'object',id:obj.id,node:args.node})
}

export function editPath(p:Project,part:Part,i:number,action:unknown){
  if(!part.knots||!part.pts[i])throw Error('Выберите узел контура')
  const updated={...part,knots:[...part.knots]}
  const affected=new Set([part.id,part.mirror?.peer])
  let shift=0
  if(action==='insert'){
    if(!part.closed&&i===part.pts.length-1)throw Error('После последнего узла нет сегмента')
    Object.assign(updated,insertKnot(part,i))
    shift=1
  }else if(action==='remove'){
    if(part.pts.length<=(part.closed?3:2))throw Error('Слишком мало узлов')
    updated.pts=part.pts.filter((_,idx)=>idx!==i)
    updated.knots.splice(i,1)
    shift=-1
  }else if(action==='corner'||action==='smooth'){
    updated.knots[i]=action==='smooth'?smoothKnot(part,i):{}
  }else throw Error('Неизвестное действие')
  const pins=p.pins?.map(group=>({...group,nodes:group.nodes
    .filter(n=>!(shift===-1&&affected.has(n.part)&&n.index===i))
    .map(n=>affected.has(n.part)&&n.index>i?{...n,index:n.index+shift}:n)}))
  const remap=(n:ObjectLinkNode)=>{
    if(n.kind!=='part'||!affected.has(n.id)||typeof n.node!=='number')return n
    if(shift===-1&&n.node===i)throw Error('Сначала отвяжите удаляемый узел')
    return n.node>i?{...n,node:n.node+shift}:n
  }
  const links=p.links?.map(l=>({...l,a:remap(l.a),b:remap(l.b)}))
  const parts=syncAll(p.parts.map(t=>t.id===part.id?updated:t),p.parts,pins,new Set([part.id]))
  if(!parts.every(validPart))throw Error('Некорректная геометрия контура')
  return {parts,links,pins}
}
