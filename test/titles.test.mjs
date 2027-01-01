import test from 'node:test'
import { mkdtempSync, unlinkSync, rmdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import assert from 'node:assert/strict'
import { topicTitle, legacyLabel, titleStream } from '../src/titles.ts'
import { StudyStore } from '../src/desktop/store.ts'
import { example } from '../src/ui/example.ts'
import { buildPrompt } from '../src/domain.ts'
const quote = 'Planejamento — identifica problemas e necessidades dos usuários.'
test('uma definição destaca o conceito sem cortar a citação', () => {
  assert.deepEqual(topicTitle(quote), { title: 'Planejamento', suggest: false })
  assert.equal(topicTitle('Arquitetura de software: define as partes.').title, 'Arquitetura de software')
  assert.equal(topicTitle('Front-end').title, 'Front-end')
  assert.equal(topicTitle('O que é um banco de dados?').title, 'Banco de dados')
  assert.equal(topicTitle('SQL').title, 'SQL')
  assert.equal(legacyLabel(quote, 'Meu título'), 'Meu título')
})
test('compatibilidade de rótulos antigos, sem alterar resposta ou âncora', () => {
  const db = new StudyStore(':memory:')
  const s = example()
  const n = s.topics[1]
  Object.assign(n, {
    title: quote.slice(0, 52) + '…',
    quote,
    example: false,
    anchor: { offset: 2, text: quote },
  })
  db.save(s)
  const restored = db.list()[0]
  assert.deepEqual(restored.topics[1], { ...n, title: 'Planejamento' })
  assert.ok(buildPrompt(restored.topics, n.id).includes(quote))
  db.close()
})
test('a migração persiste no arquivo e respeita nomes definidos pelo usuário', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ramo-title-'))
  const path = join(dir, 'test.sqlite')
  const s = example()
  const old = quote.slice(0, 52) + '…'
  Object.assign(s.topics[1], { quote, title: old, example: false })
  Object.assign(s.topics[2], { quote, title: old, example: false, customTitle: true })
  const db = new StudyStore(path)
  db.save(s)
  db.list()
  db.close()
  const check = new DatabaseSync(path)
  const saved = JSON.parse(check.prepare('SELECT json FROM studies').get().json)
  check.close()
  unlinkSync(path)
  rmdirSync(dir)
  s.topics[1].title = 'Planejamento'
  assert.deepEqual(saved, s)
})
test('título e resposta são separados mesmo quando chegam em vários pedaços', () => {
  const output = [],
    titles = []
  const s = titleStream(
    (x) => output.push(x),
    (x) => titles.push(x),
  )
  for (const part of ['[', '[RAMO: Requi', 'sitos]]', '\nA prior', 'idade']) s.push(part)
  s.flush()
  assert.deepEqual(titles, ['Requisitos'])
  assert.equal(output.join(''), 'A prioridade')
})
test('um título longo demais é ignorado e a resposta permanece legível', () => {
  const sample = 'Uma frase longa sobre a construção de um plano eficiente e verificável'
  const fallback = topicTitle(sample)
  assert.ok(fallback.title.length <= 24 && fallback.suggest && !fallback.title.includes('…'))
  for (const input of ['Texto normal', '[[RAMO: ' + sample + ']]\nTexto normal']) {
    const output = []
    const s = titleStream(
      (x) => output.push(x),
      () => assert.fail(),
    )
    s.push(input)
    s.flush()
    assert.equal(output.join(''), 'Texto normal')
  }
})
