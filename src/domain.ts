export type Status = 'writing' | 'done' | 'stopped' | 'error'
export type Point = { x: number; y: number }
export type Anchor = { offset: number; text: string }
export type Topic = Point & {
  id: string
  parent: string | null
  source?: string
  anchor?: Anchor
  quote: string
  title: string
  customTitle?: boolean
  question: string
  answer: string
  status: Status
  color: number
  favorite?: boolean
  provider?: string
  model?: string
  error?: string
  example?: boolean
}
export type Study = { id: string; title: string; updated: number; topics: Topic[]; current: string }
export type ProviderStatus = {
  connected: boolean
  models: string[]
  defaultModel?: string
  error?: string
}
export type Generation = { id: string; model: string; prompt: string; suggestTitle?: boolean }
export type Update = {
  id: string
  type: 'title' | 'text' | 'done' | 'stopped' | 'error'
  value?: string
}
export interface Bridge {
  load(): Promise<Study[]>
  save(study: Study): Promise<void>
  remove(id: string): Promise<void>
  export(study: Study): Promise<boolean>
  status(): Promise<ProviderStatus>
  login(): Promise<void>
  generate(input: Generation): Promise<void>
  stop(): Promise<void>
  listen(callback: (event: Update) => void): () => void
}
declare global {
  interface Window {
    ramo: Bridge
  }
}

export function lineage(nodes: Topic[], id: string) {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const result: Topic[] = []
  const seen = new Set<string>()
  function walk(at?: string | null) {
    if (!at || seen.has(at)) return
    seen.add(at)
    const n = byId.get(at)
    if (n) {
      walk(n.parent)
      walk(n.source)
      result.push(n)
    }
  }
  walk(id)
  return result
}

// The original conversation stays in SQLite. Only the ancestors fit into a request.
export function buildPrompt(nodes: Topic[], id: string) {
  const path = lineage(nodes, id)
  const here = path.pop()!
  let left = 28000
  const parts: string[] = []
  for (const n of path.reverse()) {
    if (left < 200) break
    const entry = [
      n.quote ? 'Trecho: ' + n.quote : '',
      'Pergunta: ' + n.question,
      'Resposta: ' + n.answer,
    ]
      .filter(Boolean)
      .join('\n')
    const piece =
      entry.length > left
        ? entry.slice(0, Math.floor(left * 0.55)) + '\n[…]\n' + entry.slice(-Math.floor(left * 0.43))
        : entry
    parts.unshift(piece)
    left -= piece.length + 4
  }
  return [
    parts.length ? 'Contexto do estudo, em ordem de leitura:\n' + parts.join('\n---\n') : '',
    here.quote ? 'Trecho selecionado no texto de origem:\n' + here.quote : '',
    'Pergunta atual:\n' + here.question,
  ]
    .filter(Boolean)
    .join('\n\n')
}
export function exportText(study: Study) {
  return (
    '# ' +
    study.title +
    '\n\n' +
    study.topics
      .map((t, i) => {
        const from = [t.parent, t.source]
          .filter(Boolean)
          .map((id) => study.topics.findIndex((n) => n.id === id) + 1)
        return [
          '## ' + (i + 1) + '. ' + t.title,
          from.length ? 'Origem: ' + from.join(' e ') : '',
          t.quote ? '> ' + t.quote.replaceAll('\n', '\n> ') : '',
          t.question !== t.title ? t.question : '',
          t.answer,
          t.status !== 'done' ? '[Resposta incompleta]' : '',
        ]
          .filter(Boolean)
          .join('\n\n')
      })
      .join('\n\n---\n\n')
  )
}
export function excerpt(s: string) {
  return s
    .replace(/^#+\s*.*\n+/, '')
    .split(/\n\s*\n/)[0]
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_~>`|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
