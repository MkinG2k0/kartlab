import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview:{ host:'127.0.0.1', port:0, open:false } })
let browser
try {
  const source = await readFile(new URL('../src/entities/project/repository/presets/spiderCartsArachnidV1.ts',import.meta.url),'utf8')
  const project = JSON.parse(source.split('Project = ')[1])
  project.id = 'combined-frame-regression'
  project.parts = project.parts.filter(({name}) => !name.startsWith('Стойка рулевой колонки'))
  const arm = project.objects.find(({type}) => type==='rear_swingarm')
  browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH || undefined, args:['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport:{ width:1440,height:900 } })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror',(error) => errors.push(String(error)))
  const root = server.resolvedUrls.local[0]+'?mcpPort=0'
  await page.goto(root)
  await page.getByLabel('Импорт проекта из JSON').setInputFiles({
    name:'assembled.kart.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project)),
  })
  await page.waitForFunction(() => location.hash.length > 2)
  const id = new URL(page.url()).hash.replace(/^#\/?/,'')
  await page.goto(root+'#/'+id+'/inspection/stiffness')
  const scope = page.getByLabel('Что считать')
  await scope.selectOption('assembled:'+arm.id)
  await page.getByText('Жёсткость рамы с маятником',{exact:true}).waitFor()
  const viewport = page.getByRole('region',{name:'Схема рамы'})
  const axle = viewport.locator('line[data-stiffness-axle]')
  await axle.waitFor()
  assert.equal(await viewport.locator('line[data-swingarm-reference="spring"]').count(),2)
  await page.getByText('Выбрать узлы из списка',{exact:true}).click()
  const first = page.locator('form select').nth(0)
  const old = await first.inputValue()
  await page.getByRole('button',{name:/1\. Опора на валу/}).click()
  const point = await axle.evaluate((line) => {
    const matrix = line.getScreenCTM()
    return new DOMPoint(Number(line.getAttribute('x2')),Number(line.getAttribute('y2'))).matrixTransform(matrix).toJSON()
  })
  await page.mouse.click(point.x,point.y)
  assert.notEqual(await first.inputValue(),old,'clicking the shaft exchanges the two axle support positions')
  for (const [i,y] of [82.63,-82.63].entries()) {
    const part = project.parts.find((part) => part.pts.some(([x,y0,z]) => x===-1052.44 && y0===y && z===313.61))
    const index = part.pts.findIndex(([x,y0,z]) => x===-1052.44 && y0===y && z===313.61)
    await page.locator('form select').nth(i+2).selectOption(JSON.stringify([part.id,index]))
  }
  await page.getByRole('button',{name:'Рассчитать'}).click()
  const result = page.getByRole('region',{name:'Результат расчёта'})
  await result.waitFor()
  const at20 = await result.locator('dd').first().innerText()
  const rate = page.getByLabel('Каждая пружина, Н/мм')
  await rate.fill('100')
  await page.getByRole('button',{name:'Рассчитать'}).click()
  await result.waitFor()
  assert.notEqual(await result.locator('dd').first().innerText(),at20)
  await page.reload()
  await axle.waitFor()
  assert.equal(await scope.inputValue(),'assembled:'+arm.id)
  assert.equal(await rate.inputValue(),'100')
  assert.doesNotMatch(await page.getByRole('group',{name:'Точки стенда'}).innerText(),/Не выбрано/)
  assert.deepEqual(errors,[])
  console.log('Combined fixture: select axle in SVG, calculate, change spring rate, reload')
} finally {
  await browser?.close()
  await new Promise((resolve) => server.httpServer.close(resolve))
}
