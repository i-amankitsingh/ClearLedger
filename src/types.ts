import type { InferenceMode } from 'firebase/ai'

export type TaskId = 'explain' | 'unusual' | 'risk' | 'compare'

export type RoutingMode = 'auto' | 'on_device' | 'cloud'

export type InferenceTarget = 'on_device' | 'cloud'

export type InferenceSource = 'on_device' | 'in_cloud'

export type DeviceState =
  | 'checking'
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable'
  | 'unsupported'

export interface DeviceStatus {
  state: DeviceState
  detail: string
}

export interface RoutingInput {
  task: TaskId
  primary: string
  secondary?: string
  mode: RoutingMode
  device: DeviceStatus
  online: boolean
}

export interface RoutingDecision {
  target: InferenceTarget
  firebaseMode: InferenceMode
  estimatedTokens: number
  reasons: string[]
  warnings: string[]
  blocked?: string
}

export interface AnalyzeResult {
  text: string
  inferenceSource: InferenceSource
  decision: RoutingDecision
  latencyMs: number
  cloudModel: string
}

export type AppCheckMode = 'debug' | 'recaptcha' | 'off' | 'not-configured'

export type RunState =
  | { status: 'idle' }
  | {
      status: 'running'
      decision: RoutingDecision
      progress: number | null
      partialText: string
      inferenceSource?: InferenceSource
    }
  | { status: 'done'; result: AnalyzeResult }
  | { status: 'error'; message: string; decision?: RoutingDecision }

export type CaptureSource = 'page' | 'pdf' | 'selection' | 'paste'

export interface CapturedDocument {
  source: CaptureSource
  title: string
  url: string
  domain: string
  text: string
  charCount: number
  truncated: boolean
  looksFinancial: boolean
  suggestedTask: TaskId
}

export type CaptureState =
  | { status: 'idle' }
  | { status: 'capturing' }
  | { status: 'ready'; document: CapturedDocument }
  | { status: 'error'; message: string; url?: string }

export interface FinancialHeuristic {
  looksFinancial: boolean
  suggestedTask: TaskId
  score: number
  signals: string[]
}
