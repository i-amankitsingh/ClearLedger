import type { CapturedDocument, CaptureSource } from '../types'
import { isPdfViewerUrl, PDF_CACHE_PREFIX } from './extension'
import { analyzeFinancial } from './financial'
import { domainFromUrl } from './format'
import { extractPdfText } from './pdf'

export const MAX_CAPTURE_CHARS = 60_000

export class CaptureError extends Error {}

export function isCapturableUrl(url: string): boolean {
  return /^https?:/i.test(url)
}

export function isPdfUrl(url: string): boolean {
  try {
    return /\.pdf$/i.test(new URL(url).pathname)
  } catch {
    return false
  }
}

function resolvePdfUrl(url: string): string | null {
  if (isPdfUrl(url)) return url
  if (!isPdfViewerUrl(url)) return null
  try {
    const parsed = new URL(url)
    const file = parsed.searchParams.get('file')
    if (file && /^https?:|^file:|^blob:/i.test(file)) return file
    const src = parsed.searchParams.get('src')
    if (src && /^https?:|^file:|^blob:/i.test(src)) return src
    const raw = parsed.search.slice(1)
    if (/^https?:/i.test(raw)) return decodeURIComponent(raw)
  } catch {
    return null
  }
  return null
}

async function cachedPdfUrl(tabId: number): Promise<string | null> {
  try {
    const key = PDF_CACHE_PREFIX + tabId
    const items = await chrome.storage.session.get(key)
    const value = items[key]
    return typeof value === 'string' ? value : null
  } catch {
    return null
  }
}

async function pdfUrlForTab(tab: chrome.tabs.Tab): Promise<string | null> {
  const url = tab.url ?? ''
  const direct = resolvePdfUrl(url)
  if (direct) return direct
  if (tab.id === undefined) return null

  // Only consult the cache when the tab cannot be read as a normal page.
  // Otherwise a stale entry could turn a regular page into a PDF capture.
  if (isPdfViewerUrl(url) || url === '' || !isCapturableUrl(url)) {
    return cachedPdfUrl(tab.id)
  }
  return null
}

async function activeTab(): Promise<chrome.tabs.Tab | null> {
  let tabs: chrome.tabs.Tab[] = []
  try {
    tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
    if (tabs.length === 0) {
      tabs = await chrome.tabs.query({ active: true, currentWindow: true })
    }
    if (tabs.length === 0) {
      tabs = await chrome.tabs.query({ active: true })
    }
  } catch (error) {
    throw new CaptureError(describeError(error))
  }
  return tabs[0] ?? null
}

// Runs inside the page via chrome.scripting.executeScript. It must be fully
// self-contained: no imports or outer-scope references.
export function pageExtractor(): {
  title: string
  url: string
  text: string
  charCount: number
  truncated: boolean
} {
  const MAX = 60_000

  const clean = (value: string): string =>
    value
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t\f\v]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()

  const read = (el: Element | null): string =>
    el instanceof HTMLElement
      ? (el.innerText || el.textContent || '').trim()
      : ''

  const body = document.body
  const bodyText = read(body)
  let root: HTMLElement | null = body
  let rootLength = bodyText.length

  const preferred = Array.from(
    document.querySelectorAll<HTMLElement>(
      'article, main, [role="main"], #content, .content, .main',
    ),
  )
  for (const node of preferred) {
    const length = read(node).length
    if (length > rootLength) {
      root = node
      rootLength = length
    }
  }

  // Only trust a narrower container when it still holds most of the page.
  if (root !== body && rootLength < bodyText.length * 0.45) {
    root = body
  }

  let text = clean(read(root) || bodyText)
  const truncated = text.length > MAX
  if (truncated) {
    const slice = text.slice(0, MAX)
    const lastSpace = slice.lastIndexOf(' ')
    text = slice
      .slice(0, lastSpace > MAX * 0.85 ? lastSpace : MAX)
      .trim()
  }

  return {
    title: document.title || location.hostname,
    url: location.href,
    text,
    charCount: text.length,
    truncated,
  }
}

interface RawCapture {
  title?: string
  url?: string
  text: string
  truncated?: boolean
}

export function toCapturedDocument(
  raw: RawCapture,
  source: CaptureSource,
): CapturedDocument {
  const text = raw.text.trim()
  const heuristic = analyzeFinancial(text)
  return {
    source,
    title: raw.title?.trim() || domainFromUrl(raw.url ?? '') || 'Untitled document',
    url: raw.url ?? '',
    domain: domainFromUrl(raw.url ?? ''),
    text,
    charCount: text.length,
    truncated: Boolean(raw.truncated),
    looksFinancial: heuristic.looksFinancial,
    suggestedTask: heuristic.suggestedTask,
  }
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.message) {
    if (/cannot access|chrome:\/\/|receiving end does not exist/i.test(error.message)) {
      return 'Chrome does not allow extensions to read this page. Paste the text instead.'
    }
    return error.message
  }
  return 'Could not read this page. Paste the text instead.'
}

export async function captureTab(tab: chrome.tabs.Tab): Promise<CapturedDocument> {
  const url = tab.url ?? ''

  // Resolve PDFs before the http(s) check: Chrome's viewer reports a
  // chrome-extension:// URL, and local PDFs use file://.
  const pdfUrl = await pdfUrlForTab(tab)

  if (pdfUrl) {
    const text = await extractPdfText(pdfUrl)
    if (!text.trim()) {
      throw new CaptureError(
        'This PDF has no selectable text. It may be a scan — paste the text instead.',
      )
    }
    return toCapturedDocument(
      { title: tab.title || 'PDF document', url: pdfUrl, text },
      'pdf',
    )
  }

  if (url.startsWith('blob:')) {
    throw new CaptureError(
      'This PDF is generated inside the page, so it cannot be read directly. Paste the text instead.',
    )
  }

  if (url.startsWith('file:')) {
    throw new CaptureError(
      'This is a local file. In chrome://extensions, enable “Allow access to file URLs” for ClearLedger, then reopen it — or paste the text instead.',
    )
  }

  if (isPdfViewerUrl(url)) {
    throw new CaptureError(
      'Chrome is showing this PDF in its built-in viewer. Open the PDF’s direct link (ending in .pdf), or paste the text instead.',
    )
  }

  if (!url) {
    throw new CaptureError(
      'Chrome did not expose this tab’s address. Reload the page, then try again — or paste the text instead.',
    )
  }

  if (!isCapturableUrl(url)) {
    throw new CaptureError(
      'This page cannot be read by extensions. Open a regular web page, or paste the text instead.',
    )
  }

  if (tab.id === undefined) {
    throw new CaptureError('Could not identify the active tab.')
  }

  let data: ReturnType<typeof pageExtractor> | undefined
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: pageExtractor,
    })
    data = injection?.result
  } catch (error) {
    // Chrome's built-in viewer serves some PDFs without a .pdf URL. When the
    // page cannot be scripted, try to fetch and parse it as a PDF instead.
    try {
      const text = await extractPdfText(url)
      if (text.trim()) {
        return toCapturedDocument(
          { title: tab.title || 'PDF document', url, text },
          'pdf',
        )
      }
    } catch {
      // Fall through to the original capture error.
    }
    throw new CaptureError(describeError(error))
  }

  if (!data || !data.text.trim()) {
    throw new CaptureError(
      'This page did not expose readable text. Try its print view, or paste the text instead.',
    )
  }

  return toCapturedDocument(
    {
      title: data.title,
      url: data.url,
      text: data.text,
      truncated: data.truncated,
    },
    'page',
  )
}

export async function captureActiveTab(): Promise<CapturedDocument> {
  const tab = await activeTab()
  if (!tab) throw new CaptureError('No active tab was found.')
  return captureTab(tab)
}

export async function detectPdfTab(): Promise<boolean> {
  try {
    const tab = await activeTab()
    return Boolean(tab && (await pdfUrlForTab(tab)))
  } catch {
    return false
  }
}

export async function capturePdfTab(): Promise<CapturedDocument> {
  const tab = await activeTab()
  if (!tab) throw new CaptureError('No active tab was found.')

  const pdfUrl = await pdfUrlForTab(tab)
  if (!pdfUrl) {
    throw new CaptureError(
      'This tab is not a PDF. Open a PDF, or paste the text instead.',
    )
  }

  const text = await extractPdfText(pdfUrl)
  if (!text.trim()) {
    throw new CaptureError(
      'This PDF has no selectable text. It may be a scan — paste the text instead.',
    )
  }

  return toCapturedDocument(
    { title: tab.title || 'PDF document', url: pdfUrl, text },
    'pdf',
  )
}
