import type { RoutingMode } from '../types'
import { isExtensionRuntime } from './extension'

const ROUTING_MODE_KEY = 'clearledger:routing-mode'

const ROUTING_MODES: RoutingMode[] = ['auto', 'on_device', 'cloud']

function isRoutingMode(value: unknown): value is RoutingMode {
  return (
    typeof value === 'string' &&
    (ROUTING_MODES as string[]).includes(value)
  )
}

function hasLocalStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined'
  } catch {
    return false
  }
}

export async function loadRoutingMode(): Promise<RoutingMode | null> {
  try {
    if (isExtensionRuntime) {
      const items = await chrome.storage.local.get(ROUTING_MODE_KEY)
      const value = items[ROUTING_MODE_KEY]
      return isRoutingMode(value) ? value : null
    }
    if (!hasLocalStorage()) return null
    const value = localStorage.getItem(ROUTING_MODE_KEY)
    return isRoutingMode(value) ? value : null
  } catch {
    return null
  }
}

export async function saveRoutingMode(mode: RoutingMode): Promise<void> {
  try {
    if (isExtensionRuntime) {
      await chrome.storage.local.set({ [ROUTING_MODE_KEY]: mode })
      return
    }
    if (!hasLocalStorage()) return
    localStorage.setItem(ROUTING_MODE_KEY, mode)
  } catch {
    // A failed preference write must never block an analysis.
  }
}
