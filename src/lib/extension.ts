export const CONTEXT_MENU_SELECTION = 'explain-ai'
export const CONTEXT_MENU_PAGE = 'clearledger-analyze-page'
export const PENDING_SELECTION_KEY = 'pending'
export const PENDING_PAGE_KEY = 'pendingPageCapture'
export const SELECTION_MESSAGE_TYPE = 'clearledger:selection'
export const PDF_VIEWER_EXTENSION_ID = 'mhjfbmdgcfjbbpaeojofohoefgiehjai'
export const PDF_CACHE_PREFIX = 'pdf:'

export function isPdfViewerUrl(url: string): boolean {
  return url.startsWith(`chrome-extension://${PDF_VIEWER_EXTENSION_ID}`)
}

export interface PendingSelection {
  text: string
  url?: string
  ts: number
}

export interface PendingPage {
  ts: number
}

export const isExtensionRuntime =
  typeof chrome !== 'undefined' && Boolean(chrome.runtime?.id)

export function isPendingSelection(value: unknown): value is PendingSelection {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as { text?: unknown; url?: unknown; ts?: unknown }
  return (
    typeof candidate.text === 'string' &&
    typeof candidate.ts === 'number' &&
    (candidate.url === undefined || typeof candidate.url === 'string')
  )
}

export function isPendingPage(value: unknown): value is PendingPage {
  if (typeof value !== 'object' || value === null) return false
  return typeof (value as { ts?: unknown }).ts === 'number'
}
