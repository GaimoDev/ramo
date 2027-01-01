import test from 'node:test'
import assert from 'node:assert/strict'
import { buildPrompt, lineage, exportText } from '../src/domain.ts'
import { StudyStore } from '../src/desktop/store.ts'
import { example, layout } from '../src/ui/example.ts'

test('a pergunta recebe o trecho escolhido e só os antecedentes do ramo', () => {
  const s = example()
  const leaf = {
    id: 'x',
    parent: s.topics[2].id,
    quote: 'SQL',
    question: 'Como funciona?',
    answer: '',
    status: 'writing',
  }
  const list = [...s.topics, leaf]
  const prompt = buildPrompt(list, 'x')
  assert.match(prompt, /Trecho selecionado no texto de origem:\nSQL/)
  assert.match(prompt, /SELECT numero/)
  assert.ok(!prompt.includes(s.topics[1].answer))
  assert.ok(prompt.endsWith(leaf.question))
})
test('o cruzamento inclui os dois caminhos sem duplicar a raiz', () => {
  const s = example()
  const list = [...s.topics, { id: 'merge', parent: s.topics[2].id, source: s.topics[4].id }]
  assert.deepEqual(
    lineage(list, 'merge').map((t) => t.id),
    [s.id, s.topics[2].id, s.topics[4].id, 'merge'],
  )
})
test('histórico muito grande preserva a pergunta e o trecho', () => {
  const root = { id: 'r', answer: 'x'.repeat(70000), question: 'O que é SQL?' }
  const leaf = { id: 'l', parent: 'r', quote: 'consulta', question: 'Como filtrar resultados?' }
  const p = buildPrompt([root, leaf], 'l')
  assert.ok(p.length < 28500)
  assert.ok(p.includes('consulta') && p.endsWith(leaf.question))
  assert.equal(root.answer.length, 70000)
})
test('salvar, interromper, editar, exportar e remover', () => {
  const store = new StudyStore(':memory:')
  const study = example()
  study.topics[2].status = 'writing'
  study.topics[2].answer = 'Parcial'
  store.save(study)
  const first = store.list()[0]
  assert.equal(first.topics[2].answer, 'Parcial')
  assert.equal(first.topics[2].status, 'stopped')
  first.title = 'Outro nome'
  store.save(first)
  assert.equal(store.list().length, 1)
  assert.match(exportText(store.list()[0]), /Outro nome/)
  assert.match(exportText(first), /> Banco de dados/)
  store.remove(first.id)
  assert.equal(store.list().length, 0)
  store.close()
})
test('organizar o mapa dá a cada cartão uma posição distinta', () => {
  const s = example()
  const topics = layout(s.topics)
  assert.deepEqual(topics, s.topics)
  assert.equal(new Set(topics.map((t) => t.x + ',' + t.y)).size, topics.length)
})
