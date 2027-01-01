import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Columns2,
  Download,
  GitBranch,
  LibraryBig,
  Map as MapIcon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
  ArrowUpRight,
  Settings2,
} from 'lucide-react'
import {
  type Study,
  type Topic,
  type Anchor,
  type ProviderStatus,
  type Update,
  buildPrompt,
} from '../domain.ts'
import { topicTitle } from '../titles.ts'
import { example, nextPosition } from './example.ts'
import { Canvas, palette } from './Canvas.tsx'
import { Reader } from './Reader.tsx'
import brand from './brand.svg'
import './style.css'

const api = window.ramo
const modes = [
  { id: 'map', icon: MapIcon, label: 'Mapa' },
  { id: 'both', icon: Columns2, label: 'Dividido' },
  { id: 'read', icon: BookOpen, label: 'Leitura' },
]
type Dialog = 'new' | 'library' | 'account' | 'menu' | 'edit' | 'remove' | 'merge' | 'delete' | 'rename'
const titles: Record<Dialog, string> = {
  new: 'Novo estudo',
  library: 'Biblioteca',
  account: 'ChatGPT',
  menu: 'Opções do tópico',
  edit: 'Editar tópico',
  remove: 'Excluir ramo?',
  merge: 'Cruzar ideias',
  delete: 'Excluir estudo?',
  rename: 'Renomear estudo',
}
const uuid = () => crypto.randomUUID()
function App({ initial }: { initial: Study[] }) {
  const [all, set] = useState(initial)
  const ref = useRef(all)
  const [id, current] = useState(initial[0].id)
  const [mode, view] = useState('both')
  const [modal, open] = useState<Dialog>()
  const [msg, setMsg] = useState(''),
    timer = useRef(0)
  const [filter, search] = useState(''),
    [stars, starred] = useState(false)
  const [status, auth] = useState<ProviderStatus>(),
    [loading, load] = useState(false)
  const [model, pick] = useState(localStorage.getItem('model') || '')
  const [merge, combine] = useState<string>()
  const [signal, pulse] = useState(0)
  const [busy, running] = useState(false)
  const [newDraft, setNewDraft] = useState('')
  const [saveError, failed] = useState(false)
  const study = all.find((s) => s.id === id)!,
    ns = study.topics
  const t = ns.find((n) => n.id === study.current)!
  const activeModel = model || status?.defaultModel || ''
  function tip(text: string) {
    setMsg(text)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMsg(''), 3100)
  }
  function change(s: Study, persist = true) {
    const next = [s, ...ref.current.filter((old) => old.id !== s.id)]
    ref.current = next
    set(next)
    if (persist) api.save(s).catch(() => failed(true))
  }
  function patch(values: Partial<Study>) {
    change({ ...study, ...values, updated: Date.now() })
  }
  function update(values: Partial<Topic>) {
    patch({ topics: ns.map((n) => (n === t ? { ...t, ...values } : n)) })
  }
  function dialog(d?: Dialog) {
    search('')
    starred(false)
    open(d)
  }
  function go(n: Topic, add = false, s = study) {
    combine(undefined)
    current(s.id)
    change({ ...s, current: n.id, updated: Date.now() })
    dialog()
    if (mode === 'map') view('both')
    if (add) pulse((x) => x + 1)
  }
  async function check(login = false) {
    load(true)
    try {
      if (login) await api.login()
      const result = await api.status()
      auth(result)
      if (!result.models.includes(model)) {
        pick('')
        localStorage.removeItem('model')
      }
    } catch (e) {
      auth({ connected: false, models: [], error: String(e) })
    } finally {
      load(false)
    }
  }
  function receive(u: Update) {
    const s = ref.current.find((s) => s.topics.some((n) => n.id === u.id))
    if (!s) return
    if (u.type === 'title') {
      if (!u.value) return
      const node = s.topics.find((n) => n.id === u.id)!
      if (node.customTitle) return
      const title = u.value
      change({
        ...s,
        title: !node.parent && s.title === node.title ? title : s.title,
        topics: s.topics.map((n) => (n === node ? { ...n, title } : n)),
      })
      return
    }
    const state = u.type === 'text' ? 'writing' : u.type
    const end = state !== 'writing'
    const topics = s.topics.map((n): Topic =>
      n.id !== u.id
        ? n
        : {
            ...n,
            status: state,
            answer: n.answer + (end ? '' : u.value || ''),
            error: u.type === 'error' ? u.value : undefined,
          },
    )
    if (end) running(false)
    const next = { ...s, topics, updated: Date.now() }
    change(next, end)
    if (!end) {
      if (!flush.current)
        flush.current = window.setTimeout(() => {
          flush.current = 0
          const latest = ref.current.find((a) => a.id === s.id)
          if (latest) api.save(latest).catch(() => failed(true))
        }, 700)
    }
  }
  const flush = useRef(0)
  useEffect(() => {
    check()
    const unsub = api.listen(receive)
    function shortcut(e: KeyboardEvent) {
      if (e.key === 'Escape') dialog()
      if (e.ctrlKey && e.key === 'k') {
        e.preventDefault()
        dialog('library')
      }
      if (e.ctrlKey && e.key === 'n') {
        e.preventDefault()
        dialog('new')
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => {
      unsub()
      window.removeEventListener('keydown', shortcut)
    }
  }, [])
  function run(s: Study, n: Topic) {
    if (busy) return
    current(s.id)
    combine(undefined)
    dialog()
    running(true)
    if (mode === 'map') view('both')
    const next = { ...s, current: n.id, updated: Date.now() }
    change(next)
    api
      .generate({
        id: n.id,
        prompt: buildPrompt(next.topics, n.id),
        model: activeModel,
        suggestTitle: !n.customTitle && (Boolean(n.source) || topicTitle(n.quote || n.question).suggest),
      })
      .catch((e) => receive({ id: n.id, type: 'error', value: String(e) }))
  }
  function ask(question: string, quote = '', fresh = false, anchor?: Anchor) {
    if (!question.trim() || busy) return
    if (status && !status.connected) {
      dialog('account')
      return
    }
    if (fresh) setNewDraft('')
    const name = merge && !fresh ? 'Síntese' : topicTitle(quote || question).title
    const leaf: Topic = {
      id: uuid(),
      parent: fresh ? null : t.id,
      source: fresh ? undefined : merge,
      quote,
      anchor,
      question,
      answer: '',
      status: 'writing',
      provider: 'ChatGPT',
      model: activeModel,
      title: name,
      color: fresh ? 0 : merge ? 5 : t.parent ? t.color : ((ns.length - 1) % 4) + 1,
      ...(fresh ? { x: 0, y: 0 } : nextPosition(ns, t)),
    }
    run(
      fresh
        ? { title: name, id: leaf.id, topics: [leaf], updated: Date.now(), current: leaf.id }
        : { ...study, topics: [...ns, leaf] },
      leaf,
    )
  }
  function retry() {
    if (!status?.connected) {
      dialog('account')
      return
    }
    const n: Topic = { ...t, status: 'writing', answer: '', model: activeModel, error: undefined }
    run({ ...study, topics: ns.map((a) => (a.id === t.id ? n : a)) }, n)
  }
  const doomed = new Set([t.id])
  for (const n of ns)
    if ((n.parent && doomed.has(n.parent)) || (n.source && doomed.has(n.source))) doomed.add(n.id)
  async function erase() {
    if (busy) return
    if (modal === 'remove') {
      patch({ topics: ns.filter((n) => !doomed.has(n.id)), current: t.parent! })
      combine(undefined)
    } else {
      const rest = all.filter((s) => s !== study)
      if (!rest.length) {
        const fresh = example()
        await api.save(fresh)
        rest.push(fresh)
      }
      await api.remove(study.id)
      ref.current = rest
      set(rest)
      current(rest[0].id)
      combine(undefined)
    }
    dialog()
  }
  const matches = (s: string) => s.toLocaleLowerCase().includes(filter.toLocaleLowerCase().trim())
  const accountText = loading ? 'Conectando…' : status?.connected ? 'ChatGPT' : 'Conectar'
  return (
    <>
      <header>
        <div className="identity">
          <button className="brand" title="Biblioteca (Ctrl+K)" onClick={() => dialog('library')}>
            <img src={brand} />
            Ramo
          </button>
          <span className="slash">/</span>
          <button className="name" title="Ver biblioteca" onClick={() => dialog('library')}>
            <span>{study.title}</span>
            <ChevronDown size={16} />
          </button>
        </div>
        <nav>
          {modes.map((m) => (
            <button key={m.id} aria-pressed={mode === m.id} onClick={() => view(m.id)}>
              <m.icon size={16} />
              {m.label}
            </button>
          ))}
        </nav>
        <div className="tools">
          <button className="account" title="Conta e modelo" onClick={() => dialog('account')}>
            <b className={status?.connected ? 'online' : ''} />
            {accountText}
            <ChevronDown size={15} />
          </button>
          <button className="primary" onClick={() => dialog('new')}>
            <Plus size={17} />
            Novo estudo
          </button>
        </div>
      </header>
      <main className={mode}>
        {mode !== 'read' && (
          <Canvas
            key={id}
            topics={ns}
            current={t.id}
            onMove={(topics) => patch({ topics })}
            onSelect={go}
          />
        )}
        <Reader
          topics={ns}
          topic={t}
          select={go}
          busy={busy}
          signal={signal}
          tip={tip}
          menu={() => dialog('menu')}
          favorite={() => update({ favorite: !t.favorite })}
          ask={(q, quote, anchor) => ask(q, quote, false, anchor)}
          retry={retry}
          merge={ns.find((n) => n.id === merge)}
          setMerge={combine}
          openMerge={() => dialog('merge')}
        />
      </main>
      {saveError && (
        <div className="saveerror">Falha ao salvar neste disco. Exporte o estudo antes de fechar.</div>
      )}
      {modal && (
        <div
          className="veil"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) dialog()
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={titles[modal]}
            className={'modal ' + modal}
            key={modal}
          >
            <div className="dialogtitle">
              <h2>{titles[modal]}</h2>
              <button title="Fechar" onClick={() => dialog()}>
                <X size={20} />
              </button>
            </div>
            {modal === 'new' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  ask(String(new FormData(e.currentTarget).get('q')).trim(), '', true)
                }}
              >
                <label>
                  O que você quer entender?
                  <textarea
                    name="q"
                    value={newDraft}
                    onChange={(e) => setNewDraft(e.target.value)}
                    rows={4}
                    required
                    maxLength={10000}
                    autoFocus
                    placeholder="Ex. Como funciona um banco de dados?"
                  />
                </label>
                <p>Sua pergunta será o ponto de partida de um novo mapa.</p>
                {!status?.connected && <p>{status?.error || 'Verificando a conexão…'}</p>}
                <button className="primary wide" disabled={busy || loading}>
                  {busy
                    ? 'Aguarde a resposta atual'
                    : status?.connected
                      ? 'Começar estudo'
                      : 'Conectar ChatGPT'}
                  <ArrowUpRight size={17} />
                </button>
              </form>
            )}
            {modal === 'account' && (
              <>
                <div className="connect">
                  <b className={status?.connected ? 'online' : ''} />{' '}
                  {loading
                    ? 'Verificando…'
                    : status?.connected
                      ? 'Conectado pelo Codex'
                      : 'Desconectado'}
                </div>
                <p>
                  O Ramo usa o login do ChatGPT no Codex deste computador. As perguntas consomem a
                  franquia do seu plano. Não há troca automática para uma API paga.
                </p>
                {status?.connected ? (
                  <label>
                    Modelo para as próximas perguntas
                    <select
                      value={model}
                      onChange={(e) => {
                        pick(e.target.value)
                        localStorage.setItem('model', e.target.value)
                      }}
                    >
                      <option value="">Padrão · {status.defaultModel}</option>
                      {status.models.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <>
                    <p className="danger">{status?.error}</p>
                    <button disabled={loading} className="primary wide" onClick={() => check(true)}>
                      Entrar com ChatGPT
                    </button>
                  </>
                )}
                <button className="row" disabled={loading} onClick={() => check()}>
                  <RefreshCw />
                  Atualizar conexão
                </button>
                <p>
                  O histórico fica no computador. Cada envio compartilha a pergunta, o trecho selecionado
                  e o contexto dos ramos de origem com a OpenAI.
                </p>
              </>
            )}
            {modal === 'library' && (
              <>
                <div className="search">
                  <Search size={18} />
                  <input
                    autoFocus
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                    placeholder="Buscar estudos e tópicos…"
                  />
                </div>
                <div className="tabs">
                  <button aria-pressed={!stars} onClick={() => starred(false)}>
                    <LibraryBig />
                    Estudos
                  </button>
                  <button aria-pressed={stars} onClick={() => starred(true)}>
                    <Bookmark />
                    Favoritos
                  </button>
                </div>
                <div className="results">
                  {all.map((s) => {
                    const results =
                      stars || filter.trim()
                        ? s.topics.filter(
                            (n) =>
                              (!stars || n.favorite) &&
                              matches([n.title, n.answer, n.question, s.title].join(' ')),
                          )
                        : [s.topics.find((n) => n.id === s.current)!]
                    return results.map((n) => (
                      <button
                        className="result"
                        key={n.id}
                        onClick={() => go(n, false, s)}
                        style={palette(n.color)}
                      >
                        <i>{stars || filter ? <GitBranch /> : <BookOpen />}</i>
                        <span>
                          <strong>{stars || filter ? n.title : s.title}</strong>
                          <small>
                            {stars || filter
                              ? s.title
                              : s.topics.length +
                                ' tópico(s) · ' +
                                new Date(s.updated).toLocaleDateString('pt-BR')}
                          </small>
                        </span>
                        <ChevronRight />
                      </button>
                    ))
                  })}
                </div>
                <button className="primary wide" onClick={() => dialog('new')}>
                  <Plus size={16} />
                  Novo estudo
                </button>
              </>
            )}
            {modal === 'merge' && (
              <>
                <p>
                  Escolha outro tópico do estudo. A nova resposta receberá o contexto dos dois caminhos.
                </p>
                <div className="results">
                  {ns
                    .filter((n) => n !== t)
                    .map((n) => (
                      <button
                        className="result"
                        key={n.id}
                        style={palette(n.color)}
                        onClick={() => {
                          combine(n.id)
                          dialog()
                        }}
                      >
                        <i>
                          <GitBranch />
                        </i>
                        <span>{n.title}</span>
                        <ChevronRight />
                      </button>
                    ))}
                </div>
              </>
            )}
            {modal === 'menu' && (
              <>
                <button className="row" onClick={() => dialog('library')}>
                  <LibraryBig />
                  Biblioteca e pesquisa
                </button>
                <button className="row" disabled={busy} onClick={() => dialog('edit')}>
                  <Pencil />
                  Editar tópico e resposta
                </button>
                <button className="row" onClick={() => dialog('rename')}>
                  <BookOpen />
                  Renomear estudo
                </button>
                <button
                  className="row"
                  onClick={async () => {
                    dialog()
                    try {
                      if (await api.export(study)) tip('Estudo exportado em Markdown')
                    } catch {
                      tip('Falha ao exportar o arquivo.')
                    }
                  }}
                >
                  <Download />
                  Exportar estudo em Markdown
                </button>
                <button className="row" onClick={() => dialog('account')}>
                  <Settings2 />
                  Conta e modelo
                </button>
                <hr />
                {t.parent && (
                  <button className="row danger" disabled={busy} onClick={() => dialog('remove')}>
                    <Trash2 />
                    Excluir ramo
                  </button>
                )}
                <button className="row danger" disabled={busy} onClick={() => dialog('delete')}>
                  <Trash2 />
                  Excluir estudo
                </button>
              </>
            )}
            {(modal === 'edit' || modal === 'rename') && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const fd = new FormData(e.currentTarget),
                    title = String(fd.get('title')).trim()
                  if (!title) return
                  if (modal === 'edit')
                    update({
                      title,
                      customTitle: t.customTitle || title !== t.title,
                      answer: String(fd.get('text')),
                      question: String(fd.get('question')),
                    })
                  else patch({ title })
                  dialog()
                }}
              >
                <label>
                  Nome
                  <input
                    autoFocus
                    name="title"
                    maxLength={100}
                    required
                    defaultValue={modal === 'rename' ? study.title : t.title}
                  />
                </label>
                {modal === 'edit' && (
                  <>
                    <label>
                      Pergunta
                      <textarea rows={2} name="question" required defaultValue={t.question} />
                    </label>
                    <label>
                      Resposta em Markdown
                      <textarea name="text" rows={10} defaultValue={t.answer} />
                    </label>
                  </>
                )}
                <button className="primary wide">Salvar alterações</button>
              </form>
            )}
            {(modal === 'remove' || modal === 'delete') && (
              <>
                <p>
                  {modal === 'delete'
                    ? 'O estudo “' +
                      study.title +
                      '” e seus ' +
                      ns.length +
                      ' tópico(s) serão excluídos.'
                    : 'O tópico “' +
                      t.title +
                      '” e todos os ramos dependentes serão excluídos (' +
                      doomed.size +
                      ' no total).'}{' '}
                  Esta ação é permanente.
                </p>
                <button className="primary wide red" onClick={erase}>
                  Confirmar exclusão
                </button>
              </>
            )}
          </section>
        </div>
      )}
      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}
    </>
  )
}
const root = createRoot(document.getElementById('root')!)
api
  .load()
  .then(async (initial) => {
    if (!initial.length) {
      const s = example()
      await api.save(s)
      initial = [s]
    }
    root.render(<App initial={initial} />)
  })
  .catch((e) => root.render(<p>Não foi possível abrir a biblioteca. {String(e)}</p>))
