import type { DeviceStatus } from '../types'

type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available'

interface PromptApi {
  availability(options?: {
    expectedInputs?: Array<{ type: 'text' | 'image' | 'audio'; languages?: string[] }>
    expectedOutputs?: Array<{ type: 'text' | 'image' | 'audio'; languages?: string[] }>
  }): Promise<Availability>
}

function getPromptApi(): PromptApi | undefined {
  if (typeof window === 'undefined') return undefined
  const candidate = (
    window as unknown as { LanguageModel?: Partial<PromptApi> }
  ).LanguageModel
  return typeof candidate?.availability === 'function'
    ? (candidate as PromptApi)
    : undefined
}

export function isDesktopChrome(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return /Chrome\//.test(ua) && !/Mobile|Android|iPhone|iPad|iPod/.test(ua)
}

const CREATE_OPTIONS = {
  expectedInputs: [{ type: 'text' as const, languages: ['en'] }],
  expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('On-device availability check timed out.')),
      ms,
    )
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

export async function getDeviceStatus(): Promise<DeviceStatus> {
  if (!isDesktopChrome()) {
    return {
      state: 'unsupported',
      detail:
        'On-device Gemini Nano needs Chrome on desktop (version 139 or newer).',
    }
  }

  const api = getPromptApi()
  if (!api) {
    return {
      state: 'unsupported',
      detail:
        'The Chrome Prompt API is not exposed. Update Chrome and enable the Gemini Nano flags at chrome://flags.',
    }
  }

  try {
    const availability = await withTimeout(
      api.availability(CREATE_OPTIONS),
      5000,
    )
    switch (availability) {
      case 'available':
        return {
          state: 'available',
          detail: 'Gemini Nano is ready. Short, private documents stay on this device.',
        }
      case 'downloadable':
        return {
          state: 'downloadable',
          detail:
            'Gemini Nano can run on this device but the model is not downloaded yet. Prepare it once for offline use.',
        }
      case 'downloading':
        return {
          state: 'downloading',
          detail:
            'Gemini Nano is downloading. Until it finishes, requests may fall back to the cloud.',
        }
      case 'unavailable':
        return {
          state: 'unavailable',
          detail:
            'This machine cannot run Gemini Nano (hardware, storage, or policy). Requests will use the cloud.',
        }
      default:
        return {
          state: 'unsupported',
          detail: 'Chrome returned an unknown on-device model state.',
        }
    }
  } catch {
    return {
      state: 'unsupported',
      detail:
        'Could not query Chrome’s on-device model. Make sure you are on Chrome 139+ desktop.',
    }
  }
}
