export interface ResultItem {
  type: 'bullet' | 'paragraph'
  text: string
}

export interface ResultSection {
  heading: string | null
  items: ResultItem[]
}

const HEADING = /^([A-Z][A-Z0-9 &/'’(),.-]{1,64}):\s*(.*)$/
const BULLET = /^[-•*–]\s+(.*)$/
const NUMBERED = /^\d+[.)]\s+(.*)$/

export function parseResult(text: string): ResultSection[] {
  const sections: ResultSection[] = []
  let current: ResultSection = { heading: null, items: [] }

  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) continue

    const heading = line.match(HEADING)
    if (heading && heading[1] === heading[1].toUpperCase()) {
      if (current.heading || current.items.length > 0) sections.push(current)
      current = { heading: heading[1], items: [] }
      const rest = heading[2].trim()
      if (rest) current.items.push({ type: 'paragraph', text: rest })
      continue
    }

    const bullet = line.match(BULLET) ?? line.match(NUMBERED)
    if (bullet) {
      current.items.push({ type: 'bullet', text: bullet[1].trim() })
    } else {
      current.items.push({ type: 'paragraph', text: line })
    }
  }

  if (current.heading || current.items.length > 0) sections.push(current)
  return sections
}

export function domainFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

export function truncateChars(text: string, max: number): string {
  if (text.length <= max) return text
  const slice = text.slice(0, max)
  const lastSpace = slice.lastIndexOf(' ')
  return `${lastSpace > max * 0.8 ? slice.slice(0, lastSpace) : slice}…`
}

export function formatCount(count: number): string {
  return count.toLocaleString()
}
