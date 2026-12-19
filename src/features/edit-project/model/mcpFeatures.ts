import { centers } from '@/entities/project/catalog'
import { driveTarget, sprocketNode, syncDrive } from '@/entities/project'
import { addObjectLink, removeObjectNodeLinks, snapNodeRole } from '@/entities/project'
import { objectSnapPoints, validateObjectParams } from '@/entities/project/catalog'
import { insertKnot, smoothKnot } from '@/entities/project/geometry'
import { syncAll, validPart, type Project, type Part, type ObjectLinkNode } from '@/entities/project'

type Args = Record<string,unknown>
const wheels = ['rear_axle','sprocket']
const shafts = ['gearbox','engine']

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
