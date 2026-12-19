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
  const parts = [{id:'rail',name:'Рельс для XZ',w:30,h:30,t:2,round:false,color:'#555555',
    pts:[[0,20,30],[210,88,-70],[500,20,180]],knots:[{},{},{}]}]
  await page.goto(server.resolvedUrls.local[0]+'?mcpPort=4179')
  await page.getByLabel('Импорт проекта из JSON').setInputFiles({
    name:'rail.kart.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({id:'side-test',name:'XZ test',date:Date.now(),parts,objects:[],groups:{}})),
  })
  await page.waitForFunction(() => location.hash.length > 2)
  await page.getByText('Рельс для XZ',{exact:true}).first().click()
  await page.getByTitle('Спереди',{exact:true}).click()
  const inspector = page.locator('.inspector')
  await inspector.locator('.node-chip').getByText('1',{exact:true}).click()
  await inspector.locator('.node-chip').getByText('3',{exact:true}).click({modifiers:['Shift']})
  await page.getByRole('button',{name:'Выпрямить между узлами 1 и 3 · XZ'}).click()
  async function getPoints() {
    assert.ok(socket)
    const r = await new Promise((resolve,reject) => {
      const t = setTimeout(()=>reject(Error('MCP timeout')),5000)
      pending = (m) => { clearTimeout(t); resolve(m) }
      socket.send(JSON.stringify({id:String(++sequence),method:'get_project',params:{}}))
    })
    return r.result.parts.find(({name})=>name==='Рельс для XZ').pts
  }
  assert.deepEqual(await getPoints(),[[0,20,30],[210,88,93],[500,20,180]])
  await page.mouse.click(350,480)
  await page.keyboard.press('Control+z')
  assert.deepEqual(await getPoints(),parts[0].pts)
  console.log('The real XZ toolbar and node action preserve plan geometry; undo restores the kink')
} finally {
  await browser?.close()
  await new Promise((resolve)=>server.httpServer.close(resolve))
}
