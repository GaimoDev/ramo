import { strict as assert } from 'node:assert'

async function explain(p, locator, mode = 'full') {
  await locator.scrollIntoViewIfNeeded()
  const quote = await locator.evaluate((el, mode) => {
    const sel = window.getSelection()
    const range = document.createRange()
    range.selectNodeContents(el)
    if (mode === 'blocks') range.setEndAfter(el.nextElementSibling)
    if (mode === 'partial') {
      range.setStart(el.querySelector('strong').firstChild, 5)
      range.setEnd(el.querySelector('del').firstChild, 5)
    }
    sel.removeAllRanges()
    sel.addRange(range)
    el.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
    return sel.toString().trim()
  }, mode)
  await p.click('.popover button:last-child')
  await p.waitForSelector('.citation')
  assert.equal(await p.textContent('.citation span'), quote)
  await p.waitForSelector('.markdown p')
  return p.getAttribute('.card.active', 'data-topic')
}

export async function highlights(p) {
  const phrase = 'Planejamento — identifica problemas e necessidades dos usuários.'
  const item = p.locator('.markdown li').filter({ hasText: phrase })
  const id = await explain(p, item)
  assert.equal(await p.textContent('.card.active strong'), 'Planejamento')
  await p.click('.back')
  await p.reload()
  await p.waitForSelector('.online', { timeout: 30000 })
  await item.waitFor()
  const mark = item.locator('mark')
  assert.equal(await mark.count(), 1)
  assert.equal(await mark.textContent(), phrase)
  assert.equal(await mark.locator('strong').textContent(), 'Planejamento')
  assert.ok(
    await mark.evaluate(
      (el) =>
        Number(getComputedStyle(el.querySelector('strong')).fontWeight) >
        Number(getComputedStyle(el).fontWeight),
    ),
  )
  await p.getByRole('button', { name: 'Leitura', exact: true }).click()
  await p.mouse.move(0, 0)
  await p
    .locator('.markdown ul')
    .first()
    .screenshot({ path: 'work/selection-continuous.png', scale: 'css' })
  await p.getByRole('button', { name: 'Dividido', exact: true }).click()
  await mark.locator('strong').click()
  assert.equal(await p.getAttribute('.card.active', 'data-topic'), id)
  await p.click('.back')
  await mark.scrollIntoViewIfNeeded()
  const end = await mark.evaluate((el) => {
    const r = [...el.getClientRects()].at(-1)
    return { x: r.right - 6, y: r.y + r.height / 2 }
  })
  await p.mouse.click(end.x, end.y)
  assert.equal(await p.getAttribute('.card.active', 'data-topic'), id)
  const paragraph = p.locator('.markdown p').nth(1)
  const original = await paragraph.textContent()
  const mixedId = await explain(p, paragraph, 'partial')
  await p.click('.back')
  await paragraph.waitFor()
  assert.equal(await paragraph.textContent(), original)
  const mixed = paragraph.locator('mark')
  assert.equal(await mixed.count(), 1)
  assert.equal(await mixed.textContent(), original.slice(5, -' inicial.'.length))
  assert.deepEqual(await mixed.evaluate((el) => [...el.children].map((c) => c.localName)), [
    'strong',
    'em',
    'span',
    'code',
    'br',
    'del',
  ])
  assert.ok(await mixed.evaluate((el) => el.getClientRects().length >= 2))
  await p.mouse.move(0, 0)
  await paragraph.screenshot({ path: 'work/selection-mixed.png', scale: 'css' })
  await mixed.locator('span').click()
  assert.equal(await p.getAttribute('.card.active', 'data-topic'), mixedId)
  await p.click('.back')
  await mixed.press('Enter')
  assert.equal(await p.getAttribute('.card.active', 'data-topic'), mixedId)
  await p.click('.back')
  const blocks = p.locator('.markdown p').nth(2)
  const blocksId = await explain(p, blocks, 'blocks')
  await p.click('.back')
  const blockMarks = p.locator('.markdown p:nth-of-type(n+3) mark')
  assert.deepEqual(await blockMarks.allTextContents(), ['Novo parágrafo.', 'Outro parágrafo.'])
  assert.deepEqual(await blockMarks.evaluateAll((els) => els.map((el) => el.tabIndex)), [0, -1])
  await blockMarks.last().click()
  assert.equal(await p.getAttribute('.card.active', 'data-topic'), blocksId)
  console.log('OK · destaque contínuo, formatação mista, quebra de linha, navegação e título curto')
}
