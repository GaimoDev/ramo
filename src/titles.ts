const titleLimit = 24
const clean = (s: string) => s.trim().replace(/\s+/gu, ' ')

function label(text: string) {
  const before = text.split(/\s+[—–-]\s+|:\s+/u, 1)[0]
  return before !== text && before.length <= titleLimit && /\p{L}/u.test(before) ? before : ''
}

// A definition already has a good title. For longer passages use a compact
// provisional label until the answer stream supplies its subject.
export function topicTitle(text: string) {
  const full = clean(text)
  const heading = label(full)
  if (heading) return { title: heading, suggest: false }
  const subject = full
    .replace(
      /^(?:o que (?:é|são)|como (?:funciona|funcionam)|o que significa|explique|defina)\s+(?:(?:um|uma|os?|as?)\s+)?/iu,
      '',
    )
    .replace(/[.?!,;]+$/u, '')
    .trim()
  const short = subject.length <= titleLimit && subject.split(' ').length <= 4
  let first = ''
  for (const word of subject.split(' ').slice(0, 4)) {
    if ((first + ' ' + word).trim().length > titleLimit) break
    first = (first + ' ' + word).trim()
  }
  first = first.replace(/\s+(?:e|ou|d[aeo]s?|para|com|em|n[ao]s?|um|uma|o|a|que)$/iu, '')
  const name = first || 'Novo tópico'
  return { title: name.charAt(0).toLocaleUpperCase('pt-BR') + name.slice(1), suggest: !short }
}

// Only migrate labels that exactly match the old automatic truncation.
export function legacyLabel(quote: string, title: string) {
  const full = clean(quote)
  const old = full.length > 53 ? full.slice(0, 52).trim() + '…' : full
  return title === old ? label(full) || title : title
}

export function titleStream(output: (text: string) => void, onTitle: (title: string) => void) {
  let first = true,
    buffer = ''
  function flush() {
    if (!first) return
    first = false
    const match = buffer.match(/^\[\[RAMO: *([^\]\r\n]+)\]\][ \t]*\r?\n/)
    if (match) {
      const title = clean(match[1])
      if (title && title.length <= titleLimit && title.split(' ').length <= 4 && /\p{L}/u.test(title))
        onTitle(title)
      buffer = buffer.slice(match[0].length).trimStart()
    }
    if (buffer) output(buffer)
    buffer = ''
  }
  return {
    push(text: string) {
      if (!first) return output(text)
      buffer += text
      if (buffer.includes('\n') || !buffer.startsWith('[') || buffer.length > 256) flush()
    },
    flush,
  }
}
