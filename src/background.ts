import {
  CONTEXT_MENU_PAGE,
  CONTEXT_MENU_SELECTION,
  PENDING_PAGE_KEY,
  PENDING_SELECTION_KEY,
  PDF_CACHE_PREFIX,
  SELECTION_MESSAGE_TYPE,
} from './lib/extension'

const SIDE_PANEL_PATH = 'sidepanel.html'

let lastSelection = ''

async function cachePdfUrl(tabId: number, url: string): Promise<void> {
  if (tabId < 0 || !/^https?:|^file:/i.test(url)) return
  try {
    await chrome.storage.session.set({ [PDF_CACHE_PREFIX + tabId]: url })
  } catch (error) {
    console.error('Could not cache the PDF URL.', error)
  }
}

// Chrome shows PDFs in a built-in viewer, so tab.url points at that viewer
// instead of the real file. Watch main-frame responses and remember the URL.
function watchPdfRequests(): void {
  const webRequest = chrome.webRequest
  if (!webRequest) return

  webRequest.onBeforeRequest.addListener(
    (details) => {
      if (details.tabId >= 0 && /\.pdf(\?|#|$)/i.test(details.url)) {
        void cachePdfUrl(details.tabId, details.url)
      }
    },
    { urls: ['<all_urls>'], types: ['main_frame'] },
  )

  webRequest.onHeadersReceived.addListener(
    (details) => {
      if (details.tabId < 0) return
      const contentType =
        details.responseHeaders
          ?.find(
            (header) => (header.name ?? '').toLowerCase() === 'content-type',
          )
          ?.value ?? ''
      if (/application\/pdf|text\/pdf/i.test(contentType)) {
        void cachePdfUrl(details.tabId, details.url)
      }
    },
    { urls: ['<all_urls>'], types: ['main_frame'] },
    ['responseHeaders'],
  )
}

watchPdfRequests()

chrome.tabs.onRemoved.addListener((tabId) => {
  void chrome.storage.session
    .remove(PDF_CACHE_PREFIX + tabId)
    .catch(() => undefined)
})

async function configureSidePanel(): Promise<void> {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
  } catch (error) {
    console.error('Could not configure the ClearLedger side panel.', error)
  }
}

function configureContextMenu(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_PAGE,
      title: 'Analyze this page with ClearLedger',
      contexts: ['page'],
    })
    chrome.contextMenus.create({
      id: CONTEXT_MENU_SELECTION,
      title: 'Explain with AI',
      contexts: ['selection'],
    })
  })
}

async function openPanel(windowId: number): Promise<boolean> {
  try {
    await chrome.sidePanel.open({ windowId })
    return true
  } catch (error) {
    console.error('Could not open the ClearLedger side panel.', error)
    return false
  }
}

async function handleMenuClick(
  info: chrome.contextMenus.OnClickData,
  tab: chrome.tabs.Tab | undefined,
): Promise<void> {
  const windowId = tab?.windowId
  if (windowId === undefined) return

  if (info.menuItemId === CONTEXT_MENU_PAGE) {
    if (!(await openPanel(windowId))) return
    try {
      await chrome.storage.session.set({ [PENDING_PAGE_KEY]: { ts: Date.now() } })
    } catch (error) {
      console.error('Could not request a page capture.', error)
    }
    return
  }

  if (info.menuItemId === CONTEXT_MENU_SELECTION) {
    // Chrome's PDF viewer blocks content scripts, so the selection has to come
    // from the context-menu event rather than the page itself.
    const text = (info.selectionText ?? '').trim() || lastSelection
    if (!text) return

    // Open first: sidePanel.open() must run inside the user gesture.
    if (!(await openPanel(windowId))) return

    try {
      await chrome.storage.session.set({
        [PENDING_SELECTION_KEY]: {
          text,
          url: tab?.url ?? '',
          ts: Date.now(),
        },
      })
    } catch (error) {
      console.error('Could not pass the selection to the side panel.', error)
    }
    lastSelection = ''
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void configureSidePanel()
  configureContextMenu()
})

chrome.runtime.onStartup.addListener(() => {
  void configureSidePanel()
  configureContextMenu()
})

chrome.contextMenus.onClicked.addListener((info, tab) => {
  void handleMenuClick(info, tab)
})

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (typeof message !== 'object' || message === null || !('type' in message)) {
    return false
  }

  if (message.type === SELECTION_MESSAGE_TYPE) {
    const text =
      'text' in message && typeof message.text === 'string'
        ? message.text.trim()
        : ''
    if (text) lastSelection = text
    sendResponse({ ok: true })
    return false
  }

  if (message.type === 'clearledger:ping') {
    sendResponse({ ok: true, sidePanel: SIDE_PANEL_PATH })
    return false
  }

  return false
})
