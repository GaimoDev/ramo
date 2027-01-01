import { highlights } from './highlights.mjs'
// Exercise the full renderer in a separate SQLite database. No model request.
import { _electron } from 'playwright-core'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'
const packaged = process.argv.includes('--packaged')
const require = createRequire(import.meta.url)
const env = { ...process.env, RAMO_DATA: resolve('work/test-' + Date.now()) }
let app
async function launch() {
  app = await _electron.launch({
    executablePath: packaged ? resolve('release/Ramo-win32-x64/Ramo.exe') : require('electron'),
    args: packaged ? [] : ['.'],
    env,
    timeout: 18000,
  })
  // Substitute only the generation transport, even if a real account exists.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('generate')
    ipcMain.handle('generate', ({ sender }, { id, prompt }) => {
      sender.send('update', {
        id,
        type: 'text',
        value:
          'Exemplo de **teste**. A palavra teste se repete.\n\n**Veja planejamento** com *ênfase*, [guia](https://example.org) e `código`.  \nRevise o ~~plano inicial~~.\n\nNovo **parágrafo**.\n\nOutro *parágrafo*.',
      })
      sender.send('update', { id, type: 'done' })
    })
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(7000)
  await page.waitForSelector('.article h1')
  await page.waitForSelector('.online', { timeout: 30000 })
  return page
}
try {
  const p = await launch()
  assert.equal(await p.locator('.card').count(), 5)
  await p.click('.tools .primary')
  await p.fill('.new textarea', 'Como organizar projetos?')
  await p.click('.new .primary')
  await p.waitForSelector('.markdown strong')
  assert.equal(await p.locator('.card').count(), 1)
  const m = p.locator('.markdown strong').first()
  const b = await m.boundingBox()
  await p.mouse.move(b.x + 1, b.y + b.height / 2)
  await p.mouse.down()
  await p.mouse.move(b.x + b.width - 1, b.y + b.height / 2, { steps: 10 })
  await p.mouse.up()
  await p.click('.popover button:first-child')
  await p.fill('.composer textarea', 'Explicar a seleção')
  await p.keyboard.press('Enter')
  await p.waitForSelector('.citation')
  assert.equal(await p.locator('.card').count(), 2)
  await p.click('.back')
  assert.equal(await p.textContent('.markdown mark'), 'teste')
  await p.click('mark')
  await p.click('.merge')
  await p.click('.result')
  await p.click('.send')
  await p.waitForSelector('.tag')
  assert.equal(await p.textContent('.tag'), 'Síntese')
  await p.click('.actions button:nth-child(2)')
  await p.click('.brand')
  await p.click('.tabs button:nth-child(2)')
  assert.equal(await p.locator('.result').count(), 1)
  await p.click('.result')
  await app.close()
  const p2 = await launch()
  assert.equal(await p2.locator('.card').count(), 3)
  await p2.click('.actions button:last-child')
  await p2.click('.menu .danger:last-child')
  await p2.click('.delete .red')
  assert.equal(await p2.locator('.card').count(), 5)
  await highlights(p2)
  console.log('OK · novo estudo, seleção, continuação, cruzamento, favoritos, persistência e remoção')
} finally {
  await app?.close()
}
