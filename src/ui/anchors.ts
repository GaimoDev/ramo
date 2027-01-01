import type { Element, ElementContent, Root } from 'hast'
import type { Topic } from '../domain.ts'

const inline = new Set(['a', 'strong', 'em', 'del', 'code', 'span', 'sup', 'sub', 'br'])
const tables = new Set(['table', 'tbody', 'thead', 'tfoot', 'tr'])

type Run = { id?: string; nodes: ElementContent[] }

// Match Range.toString() in the reader, including the displayed link addresses.
function indexText(root: Root) {
  let text = ''
  function visit(node: Root | Element) {
    if (node.type === 'element') {
      const { href, alt } = node.properties
      if (node.tagName === 'a' && typeof href === 'string' && href.startsWith('http')) {
        node.children.push({ type: 'text', value: ' (' + href + ')' })
      }
      if (node.tagName === 'img') {
        node.tagName = 'em'
        node.properties = {}
        node.children = [{ type: 'text', value: String(alt || '') }]
      }
      if (tables.has(node.tagName)) {
        node.children = node.children.filter((c) => c.type !== 'text' || c.value.trim())
      }
    }
    for (const child of node.children) {
      if (child.type === 'element') visit(child)
      if (child.type === 'text') text += child.value
    }
  }
  visit(root)
  return text
}

export function anchors(branches: Topic[]) {
  return () => (root: Root) => {
    const plain = indexText(root)
    const ranges = branches
      .filter((n) => n.quote)
      .map((n) => {
        const value = n.anchor?.text || n.quote
        const pos = n.anchor?.offset
        const start = pos !== undefined && plain.startsWith(value, pos) ? pos : plain.indexOf(value)
        return { start, end: start + value.length, id: n.id }
      })
      .filter((r) => r.start >= 0)
      .reverse()
      .sort((a, b) => a.start - b.start)
    if (!ranges.length) return

    let cursor = 0
    const focusable = new Set<string>()
    // Carry the branch ID up through inline formatting. Only split a formatted
    // element at a selection boundary, then reunite adjacent runs in its parent.
    function runs(parent: Root | Element): Run[] {
      const result: Run[] = []
      function append(node: ElementContent, id?: string) {
        const last = result.at(-1)
        if (last && last.id === id) last.nodes.push(node)
        else result.push({ id, nodes: [node] })
      }
      for (const child of parent.children) {
        if (child.type === 'text') {
          const end = cursor + child.value.length
          for (const range of ranges) {
            if (range.start >= end) break
            if (range.end <= cursor) continue
            if (cursor < range.start) append({ type: 'text', value: plain.slice(cursor, range.start) })
            const right = Math.min(end, range.end)
            append({ type: 'text', value: plain.slice(Math.max(cursor, range.start), right) }, range.id)
            cursor = right
            if (cursor === end) break
          }
          if (cursor < end) append({ type: 'text', value: plain.slice(cursor, end) })
          cursor = end
        } else if (child.type === 'element' && inline.has(child.tagName)) {
          if (!child.children.length) {
            append(child, ranges.find((r) => r.start < cursor && cursor < r.end)?.id)
          } else {
            for (const { nodes, id } of runs(child)) append({ ...child, children: nodes }, id)
          }
        } else if (child.type === 'element') {
          decorate(child)
          append(child)
        } else if (child.type !== 'doctype') append(child)
      }
      return result
    }
    // Block boundaries (list items, paragraphs, cells) need separate HTML
    // wrappers but share one destination and one keyboard stop.
    function decorate(parent: Root | Element) {
      parent.children = runs(parent).flatMap(({ id, nodes }): ElementContent[] => {
        if (!id || nodes.every((n) => n.type === 'text' && !n.value.trim())) return nodes
        const tabIndex = focusable.has(id) ? -1 : 0
        focusable.add(id)
        return [
          { type: 'element', tagName: 'mark', properties: { title: id, tabIndex }, children: nodes },
        ]
      })
    }
    decorate(root)
  }
}
