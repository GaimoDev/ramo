import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  ArrowUp,
  Bookmark,
  ChevronLeft,
  CornerDownRight,
  GitBranch,
  GitMerge,
  MoreHorizontal,
  RefreshCcw,
  Sparkles,
  Square,
  TextSelect,
  X,
  Quote,
  ArrowRight,
  Copy,
  Sprout,
} from 'lucide-react'
import type { Topic, Anchor } from '../domain.ts'
import { palette, icons } from './Canvas.tsx'

import { anchors } from './anchors.ts'

type Props = {
  topics: Topic[]
  topic: Topic
  busy: boolean
  merge?: Topic
  setMerge: (id?: string) => void
  select: (n: Topic) => void
  ask: (question: string, quote: string, anchor?: Anchor) => void
  retry: () => void
  favorite: () => void
  menu: () => void
  openMerge: () => void
  signal: number
  tip: (s: string) => void
}
export function Reader({
  topics,
  topic: t,
  busy,
  merge,
  setMerge,
  select,
  ask,
  retry,
  favorite,
  menu,
  openMerge,
  signal,
  tip,
}: Props) {
  const content = useRef<HTMLDivElement>(null),
    scroll = useRef<HTMLDivElement>(null),
    textarea = useRef<HTMLTextAreaElement>(null)
  const [selected, show] = useState<{ text: string; x: number; y: number; anchor: Anchor }>()
  const [anchor, point] = useState<Anchor>()
  const positions = useRef(new Map<string, number>())
  const drafts = useRef(new Map<string, { q: string; quote: string; anchor?: Anchor }>())
  const [quote, attach] = useState(''),
    [q, write] = useState('')
  const parent = topics.find((n) => n.id === t.parent)
  const source = topics.find((n) => n.id === t.source)
  const branches = topics.filter((n) => n.parent === t.id || n.source === t.id)
  const Icon = t.example ? icons[t.color] : t.source ? GitMerge : GitBranch
  function focus() {
    requestAnimationFrame(() => textarea.current?.focus())
  }
  useLayoutEffect(() => {
    const draft = drafts.current.get(t.id)
    scroll.current!.scrollTop = positions.current.get(t.id) || 0
    show(undefined)
    attach(draft?.quote || '')
    write(draft?.q || '')
    point(draft?.anchor)
  }, [t.id])
  useEffect(() => {
    if (signal || merge) focus()
  }, [signal, merge])
  useEffect(() => {
    const reset = () => {
      if (!window.getSelection()?.toString().trim()) show(undefined)
    }
    document.addEventListener('selectionchange', reset)
    return () => document.removeEventListener('selectionchange', reset)
  }, [])
  function selection() {
    const s = window.getSelection()
    if (
      !s ||
      !s.rangeCount ||
      s.isCollapsed ||
      !content.current?.contains(s.anchorNode) ||
      !content.current?.contains(s.focusNode) ||
      busy
    )
      return show(undefined)
    const text = s.toString().trim()
    if (!text) return
    if (text.length > 6000) {
      tip('Selecione até 6.000 caracteres.')
      return
    }
    const range = s.getRangeAt(0)
    const before = document.createRange()
    before.selectNodeContents(content.current!)
    before.setEnd(range.startContainer, range.startOffset)
    const raw = range.toString()
    const anchor = {
      text: raw.trim(),
      offset: before.toString().length + raw.length - raw.trimStart().length,
    }
    const r = range.getBoundingClientRect()
    show({
      text,
      anchor,
      x: Math.max(165, Math.min(innerWidth - 165, r.x + r.width / 2)),
      y: r.top > 145 ? r.top - 52 : r.bottom + 8,
    })
  }
  function send(question = q, ref = quote, at = anchor) {
    if (busy || !question.trim()) return
    drafts.current.delete(t.id)
    ask(question.trim(), ref, at)
    show(undefined)
    window.getSelection()?.removeAllRanges()
  }
  function open(n: Topic) {
    if (window.getSelection()?.toString()) return
    select(n)
  }
  return (
    <section className="reader" style={palette(t.color)}>
      <div className="readerhead">
        {parent ? (
          <button className="back" onClick={() => select(parent)} title="Voltar ao tópico anterior">
            <ChevronLeft size={17} />
            <span>{parent.title}</span>
          </button>
        ) : (
          <div className="rootlabel">
            <Sprout size={18} /> Pergunta inicial
          </div>
        )}
        <div className="actions">
          <button
            title="Copiar resposta"
            onClick={() => navigator.clipboard.writeText(t.answer).then(() => tip('Resposta copiada'))}
          >
            <Copy />
          </button>
          <button title={t.favorite ? 'Remover dos favoritos' : 'Favoritar tópico'} onClick={favorite}>
            <Bookmark fill={t.favorite ? 'currentColor' : 'none'} />
          </button>
          <button title="Opções do tópico" onClick={menu}>
            <MoreHorizontal />
          </button>
        </div>
      </div>
      <div
        className="scroll"
        ref={scroll}
        onScroll={(e) => {
          positions.current.set(t.id, e.currentTarget.scrollTop)
          show(undefined)
        }}
      >
        <div className="article">
          {t.parent && (
            <div className="tag">
              <Icon size={16} />
              {t.source ? 'Síntese' : t.quote ? 'Ramo de um trecho' : 'Continuação'}
            </div>
          )}
          {t.quote && (
            <button className="citation" title={t.quote} onClick={() => parent && select(parent)}>
              <Quote size={16} />
              <span>{t.quote}</span>
            </button>
          )}
          {source && (
            <button className="citation" onClick={() => select(source)}>
              <GitMerge size={15} />
              {source.title}
            </button>
          )}
          <h1>{t.question}</h1>
          {!t.parent && t.example && (
            <div className="tip">
              <TextSelect size={17} />
              Selecione um trecho da resposta para criar um ramo.
            </div>
          )}
          <div ref={content} className="markdown" onMouseUp={selection} onKeyUp={selection}>
            <Markdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[anchors(branches.filter((n) => n.parent === t.id))]}
              skipHtml
              components={{
                mark: ({ title, children, tabIndex }) => {
                  const target = branches.find((n) => n.id === title)
                  return target ? (
                    <mark
                      tabIndex={tabIndex}
                      role="link"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') select(target)
                      }}
                      onClick={() => open(target)}
                      title={'Abrir ramo · ' + target.title}
                      style={palette(target.color)}
                    >
                      {children}
                    </mark>
                  ) : (
                    <>{children}</>
                  )
                },
                a: ({ children, href }) => <span title={href}>{children}</span>,
              }}
            >
              {t.answer}
            </Markdown>
          </div>
          {t.status === 'writing' && (
            <div className="waiting">
              <Sparkles size={16} /> {t.answer ? 'Escrevendo…' : 'Preparando a resposta…'}
            </div>
          )}
          {(t.status === 'stopped' || t.status === 'error') && (
            <div className="warn">
              {t.status === 'stopped' ? 'Resposta interrompida.' : t.error}
              <button disabled={busy} onClick={retry}>
                <RefreshCcw size={15} /> Tentar novamente
              </button>
            </div>
          )}
          <div className="meta">
            {t.example ? 'Exemplo editável' : (t.provider || 'Ramo') + (t.model ? ' · ' + t.model : '')}
          </div>
          {branches.length > 0 && (
            <div className="related">
              <h4>Ramos conectados</h4>
              {branches.map((n) => (
                <button key={n.id} style={palette(n.color)} onClick={() => select(n)}>
                  <CornerDownRight size={17} />
                  <span>{n.title}</span>
                  <ArrowRight size={16} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {selected && (
        <div
          className="popover"
          style={{ left: selected.x, top: selected.y }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            onClick={() => {
              attach(selected.text)
              point(selected.anchor)
              drafts.current.set(t.id, { q, quote: selected.text, anchor: selected.anchor })
              show(undefined)
              window.getSelection()?.removeAllRanges()
              focus()
            }}
          >
            <GitBranch size={16} />
            Criar ramo
          </button>
          <button
            onClick={() =>
              send('Pode explicar esse trecho com um exemplo prático?', selected.text, selected.anchor)
            }
          >
            <Sparkles size={15} />
            Explicar
          </button>
        </div>
      )}
      <div className="composerpad">
        <div className="composer">
          {(quote || merge) && (
            <div className="attachment">
              {merge ? <GitMerge size={15} /> : <Quote size={15} />}
              <span>{merge?.title || quote}</span>
              <button
                title="Remover contexto"
                onClick={() => {
                  attach('')
                  point(undefined)
                  drafts.current.set(t.id, { q, quote: '' })
                  setMerge()
                }}
              >
                <X size={15} />
              </button>
            </div>
          )}
          <textarea
            ref={textarea}
            aria-label="Pergunta ao ChatGPT"
            rows={1}
            maxLength={10000}
            placeholder={
              busy
                ? 'Aguarde a resposta…'
                : merge
                  ? 'Como relacionar estes dois tópicos?'
                  : quote
                    ? 'O que quer saber sobre o trecho?'
                    : 'Pergunte sobre este tópico…'
            }
            value={q}
            onChange={(e) => {
              write(e.target.value)
              drafts.current.set(t.id, { q: e.target.value, quote, anchor })
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                send(q || (merge ? 'Como relacionar estes dois tópicos?' : ''))
              }
            }}
          />
          <div className="composerrow">
            <span className="from">
              <GitBranch size={15} />
              <span>{t.parent ? t.title : 'Pergunta inicial'}</span>
            </span>
            {topics.length > 1 && !merge && (
              <button
                title="Conectar a outro tópico"
                className="merge"
                disabled={busy}
                onClick={openMerge}
              >
                <GitMerge size={15} />
                Cruzar ideias
              </button>
            )}
            {busy ? (
              <button className="send" title="Interromper resposta" onClick={() => window.ramo.stop()}>
                <Square fill="currentColor" size={14} />
              </button>
            ) : (
              <button
                className="send"
                title="Enviar pergunta"
                disabled={!q.trim() && !merge}
                onClick={() => send(q || 'Como relacionar estes dois tópicos?')}
              >
                <ArrowUp size={20} />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
