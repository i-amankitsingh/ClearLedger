export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'strong'; value: string }
  | { type: 'em'; value: string }
  | { type: 'code'; value: string }
  | { type: 'del'; value: string }
  | { type: 'amount'; value: string }

export type MarkdownBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'quote'; text: string }
  | { type: 'rule' }
  | { type: 'table'; header: string[]; rows: string[][] }

const SECTION_HEADING = /^([A-Z][A-Z0-9 &/'’(),.:-]{1,72}):\s*(.*)$/
const BOLD_HEADING = /^\*\*([A-Z][A-Z0-9 &/'’(),.:-]{1,72}?)\*\*:?\s*(.*)$/
const MD_HEADING = /^(#{1,6})\s+(.+)$/
const BULLET = /^\s*[-*•–]\s+(.+)$/
const NUMBERED = /^\s*\d+[.)]\s+(.+)$/
const RULE = /^\s*(?:---+|\*\*\*+|___+)\s*$/
const QUOTE = /^\s*>\s?(.*)$/
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?\s*$/
const INLINE =
  /(\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`)/g
const AMOUNT =
  /(?:[$€£¥₹]\s?\d[\d,]*(?:\.\d+)?|\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b|\b\d+(?:\.\d+)?%)/g

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

function pushText(tokens: InlineToken[], value: string): void {
  if (!value) return

  let last = 0
  for (const match of value.matchAll(AMOUNT)) {
    const index = match.index ?? 0
    if (index > last) {
      tokens.push({ type: 'text', value: value.slice(last, index) })
    }
    tokens.push({ type: 'amount', value: match[0] })
    last = index + match[0].length
  }

  if (last < value.length) {
    tokens.push({ type: 'text', value: value.slice(last) })
  }
}

export function parseInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = []
  let last = 0

  for (const match of text.matchAll(INLINE)) {
    const index = match.index ?? 0
    if (index > last) pushText(tokens, text.slice(last, index))

    const raw = match[0]
    if (raw.startsWith('**') && raw.endsWith('**')) {
      tokens.push({ type: 'strong', value: raw.slice(2, -2) })
    } else if (raw.startsWith('__') && raw.endsWith('__')) {
      tokens.push({ type: 'strong', value: raw.slice(2, -2) })
    } else if (raw.startsWith('~~') && raw.endsWith('~~')) {
      tokens.push({ type: 'del', value: raw.slice(2, -2) })
    } else if (raw.startsWith('`') && raw.endsWith('`')) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) })
    } else if (
      (raw.startsWith('*') && raw.endsWith('*')) ||
      (raw.startsWith('_') && raw.endsWith('_'))
    ) {
      tokens.push({ type: 'em', value: raw.slice(1, -1) })
    } else {
      pushText(tokens, raw)
    }

    last = index + raw.length
  }

  if (last < text.length) pushText(tokens, text.slice(last))
  return tokens
}

function headingFrom(line: string): { text: string; rest: string } | null {
  const md = line.match(MD_HEADING)
  if (md) return { text: md[2].trim(), rest: '' }

  const bold = line.match(BOLD_HEADING)
  if (bold && bold[1] === bold[1].toUpperCase()) {
    return { text: bold[1].replace(/:$/, '').trim(), rest: bold[2].trim() }
  }

  const section = line.match(SECTION_HEADING)
  if (section && section[1] === section[1].toUpperCase()) {
    return { text: section[1].replace(/:$/, '').trim(), rest: section[2].trim() }
  }

  return null
}

export function parseMarkdown(text: string): MarkdownBlock[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const blocks: MarkdownBlock[] = []
  let paragraph: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null

  const flushParagraph = () => {
    const value = paragraph.join(' ').replace(/\s+/g, ' ').trim()
    if (value) blocks.push({ type: 'paragraph', text: value })
    paragraph = []
  }

  const flushList = () => {
    if (list && list.items.length > 0) {
      blocks.push({ type: 'list', ordered: list.ordered, items: list.items })
    }
    list = null
  }

  const flushAll = () => {
    flushParagraph()
    flushList()
  }

  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index]
    const line = raw.trim()

    if (!line) {
      flushAll()
      continue
    }

    // Pipe tables: header row followed by a separator row.
    if (
      line.includes('|') &&
      index + 1 < lines.length &&
      TABLE_SEPARATOR.test(lines[index + 1])
    ) {
      flushAll()
      const header = splitTableRow(line)
      const rows: string[][] = []
      let cursor = index + 2
      while (cursor < lines.length && lines[cursor].includes('|')) {
        const row = splitTableRow(lines[cursor])
        if (row.some(Boolean)) rows.push(row)
        cursor += 1
      }
      blocks.push({ type: 'table', header, rows })
      index = cursor - 1
      continue
    }

    if (RULE.test(line)) {
      flushAll()
      blocks.push({ type: 'rule' })
      continue
    }

    const heading = headingFrom(line)
    if (heading) {
      flushAll()
      blocks.push({ type: 'heading', level: 2, text: heading.text })
      if (heading.rest) paragraph.push(heading.rest)
      continue
    }

    const quote = line.match(QUOTE)
    if (quote) {
      flushAll()
      blocks.push({ type: 'quote', text: quote[1].trim() })
      continue
    }

    const bullet = line.match(BULLET)
    if (bullet) {
      flushParagraph()
      if (list && list.ordered) flushList()
      list ??= { ordered: false, items: [] }
      list.items.push(bullet[1].trim())
      continue
    }

    const numbered = line.match(NUMBERED)
    if (numbered) {
      flushParagraph()
      if (list && !list.ordered) flushList()
      list ??= { ordered: true, items: [] }
      list.items.push(numbered[1].trim())
      continue
    }

    // A wrapped line continues the current list item.
    if (list && /^\s{2,}\S/.test(raw)) {
      const lastIndex = list.items.length - 1
      list.items[lastIndex] = `${list.items[lastIndex]} ${line}`
      continue
    }

    flushList()
    paragraph.push(line)
  }

  flushAll()
  return blocks
}
