const SELECTION_MESSAGE_TYPE = 'clearledger:selection'

function readSelection(): string {
  const active = document.activeElement
  if (
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement
  ) {
    const start = active.selectionStart
    const end = active.selectionEnd
    if (start !== null && end !== null && end > start) {
      return active.value.slice(start, end).trim()
    }
  }

  return window.getSelection()?.toString().trim() ?? ''
}

function publishSelection(): void {
  const text = readSelection()
  if (!text) return

  try {
    void chrome.runtime
      .sendMessage({ type: SELECTION_MESSAGE_TYPE, text })
      .catch(() => undefined)
  } catch {
    // The extension was reloaded; ignore this page until it refreshes.
  }
}

document.addEventListener('contextmenu', publishSelection, {
  capture: true,
  passive: true,
})
