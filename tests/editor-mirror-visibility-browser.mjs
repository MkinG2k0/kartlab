import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview:{host:'127.0.0.1',port:0,open:false} })
let browser
try {
  browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH || undefined,args:['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport:{width:1440,height:900} })
  page.setDefaultTimeout(10000)
  let socket, sequence = 0, pending
  await page.routeWebSocket('ws://127.0.0.1:4179/', (ws) => ws.onMessage((raw) => {
    const m = JSON.parse(String(raw))
    if (m.type==='hello') socket=ws
    if (m.id===String(sequence) && pending) pending(m)
  }))
  const p = {id:'left',name:'Рельс левый',w:30,h:30,t:2,round:false,color:'#555555',
    pts:[[0,100,30],[450,100,30]],mirror:{peer:'right',axis:1,origin:[0,0,0]}}
  const q = {...p,id:'right',name:'Рельс правый',pts:[[0,-100,30],[450,-100,30]],mirror:{...p.mirror,peer:'left'}}
  const other = {...p,id:'other',name:'Не связана',pts:[[0,0,0],[450,0,0]],mirror:undefined}
  const o = { id:'box1', name:'Парный объект 1', type:'box', category:'primitive', color:'#dddddd',
    pos:[0,300,0],rot:[0,0,0],params:{w:50,d:50,h:50},mirror:{peer:'box2',axis:1,origin:[0,0,0]} }
  const o2 = {...o,id:'box2',name:'Парный объект 2',pos:[0,-300,0],mirror:{...o.mirror,peer:'box1'}}
  await page.goto(server.resolvedUrls.local[0]+'?mcpPort=4179')
  await page.getByLabel('Импорт проекта из JSON').setInputFiles({
    name:'mirror.kart.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({id:'paired-visibility',name:'Парная видимость',date:Date.now(),parts:[p,q,other],objects:[o,o2],groups:{}})),
  })
  await page.waitForSelector('.stage canvas')
  const row = (name) => page.locator('.tree-row').filter({ has:page.getByText(name,{exact:true}) })
  async function rpc(method,params={}) {
    assert.ok(socket)
    const r = await new Promise((resolve,reject) => {
      const t = setTimeout(()=>reject(Error('MCP timeout')),5000)
      pending = (m) => { clearTimeout(t); resolve(m) }
      socket.send(JSON.stringify({id:String(++sequence),method,params}))
    })
    if (r.error) throw Error(r.error)
    return r.result
  }
  await row(p.name).getByTitle('Скрыть',{exact:true}).click()
  await row(q.name).getByTitle('Показать',{exact:true}).waitFor()
  assert.deepEqual((await rpc('get_project')).parts.filter((part) => part.hidden).map((part) => part.name), [p.name,q.name])
  await row(q.name).getByTitle('Показать',{exact:true}).click()
  await row(p.name).getByTitle('Скрыть',{exact:true}).waitFor()
  assert.deepEqual(await rpc('set_visibility',{ids:[o.id],visible:false}),{visible:false,updatedParts:0,updatedObjects:2})
  assert.deepEqual((await rpc('get_project')).objects.filter((object) => object.hidden).map((obj) => obj.id),[o.id,o2.id])
  assert.deepEqual(await rpc('set_visibility',{ids:[o2.id],visible:true}),{visible:true,updatedParts:0,updatedObjects:2})
  assert.deepEqual((await rpc('get_project')).objects.filter((object) => object.hidden),[])
  console.log('Both eye buttons synchronize the rail pair; MCP synchronizes the object pair')
} finally {
  await browser?.close()
  await new Promise((resolve)=>server.httpServer.close(resolve))
}
