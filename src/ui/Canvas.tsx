import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import {
  Blocks,
  Database,
  FlaskConical,
  BriefcaseBusiness,
  Plus,
  Minus,
  Scan,
  Waypoints,
  Bookmark,
  GitMerge,
  GitBranch,
  BookOpen,
} from 'lucide-react'
import type { Topic, Point } from '../domain.ts'
import { excerpt } from '../domain.ts'
import { layout } from './example.ts'
import art from './laptop.svg'

const colors = [
  ['#164b3d', '#e8f3eb', '#6ca892'],
  ['#7a52ac', '#f2ecff', '#ab87df'],
  ['#0a8069', '#ddf5eb', '#47b79f'],
  ['#bf582d', '#ffede3', '#f39265'],
  ['#4463c3', '#e8efff', '#7797ee'],
  ['#a7587a', '#ffedf5', '#d88da9'],
]
export function palette(i: number) {
  const [ink, tint, line] = colors[i % colors.length]
  return { '--accent': ink, '--tint': tint, '--line': line } as CSSProperties
}
export const icons = [BookOpen, Blocks, Database, FlaskConical, BriefcaseBusiness, GitMerge]
type Cam = Point & { z: number }
type Props = {
  topics: Topic[]
  current: string
  onSelect: (t: Topic, add: boolean) => void
  onMove: (ns: Topic[]) => void
}
function wire(a: Topic, b: Topic) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    xs = Math.sign(dx),
    ys = Math.sign(dy)
  const horizontal = Math.abs(dx) > Math.abs(dy) * 1.25
  const offset = (n: Topic) => (n.parent ? 81 : 103)
  const p = horizontal
    ? [a.x + xs * (a.parent ? 140 : 151), a.y]
    : [a.x + Math.min(Math.abs(dx) * 0.52, 77) * xs, a.y + ys * offset(a)]
  const q = horizontal ? [b.x - 140 * xs, b.y] : [b.x, b.y - ys * offset(b)]
  const x = (q[0] + p[0]) / 2,
    y = (p[1] + q[1]) / 2
  const d = 'M' + p + ' C' + (horizontal ? [x, p[1], x, q[1]] : [p[0], y, q[0], y]) + ' ' + q
  return (
    <g key={a.id + b.id} style={palette(b.color)} fill="none" stroke="var(--line)" strokeWidth={2.4}>
      <path d={d} strokeDasharray={b.source === a.id ? '6 4' : undefined} />
      {[p, q].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} fill="white" r={4} />
      ))}
    </g>
  )
}
export function Canvas({ topics, current, onMove, onSelect }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [cam, set] = useState<Cam>({ x: 0, y: 0, z: 1 })
  const [temp, move] = useState<{ id: string } & Point>()
  const all = temp ? topics.map((n) => (n.id === temp.id ? { ...n, ...temp } : n)) : topics
  const drag = useRef<{ start: Point; cam: Cam; target?: Topic; moved?: boolean } | undefined>(undefined)
  const snapshot = useRef({ topics, current })
  snapshot.current = { topics, current }
  function fit(nodes = topics, focus?: string) {
    const box = ref.current
    if (!box) return
    const w = box.clientWidth,
      h = box.clientHeight
    const l = Math.min(...nodes.map((n) => n.x - 153)),
      r = Math.max(...nodes.map((n) => n.x + 153))
    const t = Math.min(...nodes.map((n) => n.y - (n.parent ? 86 : 105))),
      b = Math.max(...nodes.map((n) => n.y + (n.parent ? 86 : 105)))
    const z = Math.min(1.1, (w - 55) / (r - l), (h - 105) / (b - t))
    const here = nodes.find((n) => n.id === focus)
    if (here && z < 0.63) {
      set({ x: w / 2 - here.x * 0.88, y: h / 2 - here.y * 0.88, z: 0.88 })
      return
    }
    set({ x: w / 2 - ((l + r) * z) / 2, y: h / 2 - 10 - ((t + b) * z) / 2, z })
  }
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => fit(snapshot.current.topics, snapshot.current.current))
    ro.observe(ref.current!)
    return () => ro.disconnect()
  }, [topics[0].id, topics.length])
  useLayoutEffect(() => {
    const n = topics.find((n) => n.id === current),
      box = ref.current!
    if (!n) return
    set((prev) => {
      const w = box.clientWidth,
        h = box.clientHeight,
        z = prev.z
      if (
        z >= 0.68 &&
        Math.abs(n.x * z + prev.x - w / 2) < w / 2 - 151 * z &&
        Math.abs(n.y * z + prev.y - h / 2) < h / 2 - 110 * z
      )
        return prev
      const zoom = Math.max(0.88, z)
      return { x: w / 2 - n.x * zoom, y: h / 2 - n.y * zoom, z: zoom }
    })
  }, [current])
  const zoom = (k: number, x = ref.current!.clientWidth / 2, y = ref.current!.clientHeight / 2) =>
    set((c) => {
      const z = Math.min(2.2, Math.max(0.08, c.z * k))
      return { x: x - ((x - c.x) * z) / c.z, y: y - ((y - c.y) * z) / c.z, z }
    })
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || (e.target as Element).closest('button')) return
    const id = (e.target as Element).closest<HTMLElement>('[data-topic]')?.dataset.topic
    drag.current = {
      target: topics.find((n) => n.id === id),
      start: { x: e.clientX, y: e.clientY },
      cam,
    }
    ref.current!.setPointerCapture(e.pointerId)
  }
  function moving(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d) return
    const x = e.clientX - d.start.x,
      y = e.clientY - d.start.y
    if (!d.moved && Math.hypot(x, y) < 4) return
    d.moved = true
    if (d.target) move({ id: d.target.id, x: d.target.x + x / d.cam.z, y: d.target.y + y / d.cam.z })
    else set({ ...d.cam, x: d.cam.x + x, y: d.cam.y + y })
  }
  function end() {
    const d = drag.current
    drag.current = undefined
    move(undefined)
    if (d?.target) {
      if (!d.moved) onSelect(d.target, false)
      else if (temp) onMove(all)
    }
  }
  const space = 22 * cam.z * (cam.z < 0.56 ? 2 : 1)
  return (
    <div
      className="canvas"
      ref={ref}
      onPointerDown={down}
      onPointerMove={moving}
      onPointerUp={end}
      onPointerCancel={end}
      onWheel={(e) => {
        const r = ref.current!.getBoundingClientRect()
        zoom(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top)
      }}
      style={{
        backgroundSize: space + 'px ' + space + 'px',
        backgroundPosition: cam.x + 'px ' + cam.y + 'px',
      }}
    >
      <div
        className="world"
        style={{ transform: 'translate(' + cam.x + 'px,' + cam.y + 'px) scale(' + cam.z + ')' }}
      >
        <svg width="1" height="1" className="wires">
          {all.map((n) =>
            [n.parent, n.source].map((id) => {
              const parent = all.find((p) => p.id === id)
              return parent ? wire(parent, n) : null
            }),
          )}
        </svg>
        {all.map((n) => {
          const Icon = n.example ? icons[n.color] : n.source ? GitMerge : GitBranch
          return (
            <article
              key={n.id}
              data-topic={n.id}
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.target === e.currentTarget) onSelect(n, false)
              }}
              className={'card ' + (n.parent ? '' : 'seed ') + (n.id === current ? 'active' : '')}
              style={{ ...palette(n.color), left: n.x, top: n.y }}
            >
              {n.parent ? (
                <>
                  <div className="cardtop">
                    <i>
                      <Icon size={20} />
                    </i>
                    {n.favorite && <Bookmark size={15} fill="currentColor" />}
                    <button className="add" onClick={() => onSelect(n, true)} title="Criar ramo daqui">
                      <Plus size={18} />
                    </button>
                  </div>
                  <strong title={n.title}>{n.title}</strong>
                  <p>
                    {excerpt(n.answer) || (n.status === 'writing' ? 'Escrevendo…' : 'Resposta pendente')}
                  </p>
                </>
              ) : (
                <>
                  <img src={art} draggable={false} alt="" />
                  <small>Pergunta inicial</small>
                  <strong title={n.title}>{n.title}</strong>
                  <button
                    className="add"
                    onClick={() => onSelect(n, true)}
                    title="Criar ramo da pergunta inicial"
                  >
                    <Plus size={17} />
                  </button>
                </>
              )}
            </article>
          )
        })}
      </div>
      <div className="zoom panel">
        <button title="Diminuir" onClick={() => zoom(0.82)}>
          <Minus />
        </button>
        <button title="Tamanho original" onClick={() => zoom(1 / cam.z)}>
          {Math.round(cam.z * 100)}%
        </button>
        <button title="Ampliar" onClick={() => zoom(1.22)}>
          <Plus />
        </button>
        <em />
        <button title="Enquadrar mapa" onClick={() => fit()}>
          <Scan />
        </button>
        <button
          title="Reorganizar ramos"
          onClick={() => {
            const ns = layout(topics)
            onMove(ns)
            fit(ns)
          }}
        >
          <Waypoints />
        </button>
      </div>
      <span className="count">
        <GitBranch size={15} />
        {topics.length} {topics.length === 1 ? 'tópico' : 'tópicos'}
      </span>
    </div>
  )
}
