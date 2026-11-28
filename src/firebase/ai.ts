import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
} from 'firebase/ai'
import type {
  AI,
  EnhancedGenerateContentResponse,
  OnDeviceParams,
} from 'firebase/ai'
import { SYSTEM_PROMPT } from '../lib/prompts'
import type {
  AnalyzeResult,
  InferenceSource,
  RoutingDecision,
} from '../types'
import { cloudModel, firebaseApp, isFirebaseConfigured } from './client'

let aiInstance: AI | null = null

function getAi(): AI {
  if (!firebaseApp) {
    throw new Error(
      'Firebase is not configured. Copy .env.example to .env.local, add your web app config, and rebuild.',
    )
  }
  aiInstance ??= getAI(firebaseApp, { backend: new GoogleAIBackend() })
  return aiInstance
}

const onDeviceParams: OnDeviceParams = {
  createOptions: {
    expectedInputs: [{ type: 'text', languages: ['en'] }],
    expectedOutputs: [{ type: 'text', languages: ['en'] }],
    initialPrompts: [
      {
        role: 'system',
        content: [{ type: 'text', value: SYSTEM_PROMPT }],
      },
    ],
  },
}

function createModel(decision: RoutingDecision) {
  return getGenerativeModel(getAi(), {
    mode: decision.firebaseMode,
    inCloudParams: {
      model: cloudModel,
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 1600,
      },
    },
    onDeviceParams,
  })
}

export async function prepareDeviceModel(
  onProgress?: (progress: number) => void,
): Promise<void> {
  const model = getGenerativeModel(getAi(), {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams,
  })
  await model.initializeDeviceModel(onProgress)
}

function responseText(response: EnhancedGenerateContentResponse): string {
  try {
    return response.text()
  } catch {
    return ''
  }
}

/**
 * Gemini Nano's stream has historically emitted cumulative chunks, while the
 * cloud stream emits deltas. Detect the shape and merge either one into a
 * single running string so the live view never repeats or drops text.
 */
function createStreamMerger(): (chunk: string) => string {
  let text = ''
  let cumulative = false

  return (chunk: string): string => {
    if (!chunk) return text
    if (!text) {
      text = chunk
      return text
    }

    // A chunk that extends everything seen so far is cumulative output.
    if (chunk.startsWith(text) && chunk.length > text.length) {
      cumulative = true
      text = chunk
      return text
    }

    if (cumulative) {
      // Ignore stale cumulative chunks that are shorter than what we have.
      if (chunk.length >= text.length) text = chunk
      return text
    }

    text += chunk
    return text
  }
}

interface AnalyzeOptions {
  decision: RoutingDecision
  prompt: string
  awaitDeviceInit?: boolean
  onDownloadProgress?: (progress: number) => void
  onChunk?: (text: string, source?: InferenceSource) => void
}

export async function analyzeDocument({
  decision,
  prompt,
  awaitDeviceInit = false,
  onDownloadProgress,
  onChunk,
}: AnalyzeOptions): Promise<AnalyzeResult> {
  if (!isFirebaseConfigured) {
    throw new Error(
      'Firebase is not configured. Add your Firebase web app values to .env.local, then rebuild.',
    )
  }

  const model = createModel(decision)

  if (decision.target === 'on_device') {
    if (decision.firebaseMode === InferenceMode.ONLY_ON_DEVICE) {
      await model.initializeDeviceModel(onDownloadProgress)
    } else if (awaitDeviceInit) {
      await model
        .initializeDeviceModel(onDownloadProgress)
        .catch(() => undefined)
    } else {
      void model
        .initializeDeviceModel(onDownloadProgress)
        .catch(() => undefined)
    }
  }

  const startedAt = performance.now()
  const { stream, response } = await model.generateContentStream(prompt)

  // If the stream fails mid-flight, the aggregation promise can reject too.
  // Attach a handler now so that failure is not reported as unhandled.
  const aggregatedPromise = response.catch(() => undefined)

  const mergeChunk = createStreamMerger()
  let streamed = ''
  let source: InferenceSource | undefined

  for await (const chunk of stream) {
    if (chunk.inferenceSource) source = chunk.inferenceSource
    streamed = mergeChunk(responseText(chunk))
    onChunk?.(streamed, source)
  }

  const aggregated = await aggregatedPromise
  source = aggregated?.inferenceSource ?? source

  // The merged stream is authoritative: it is correct for both cumulative and
  // delta chunks. The SDK aggregate is a fallback if no chunk was readable.
  const text =
    streamed.trim() || (aggregated ? responseText(aggregated).trim() : '')
  const latencyMs = Math.round(performance.now() - startedAt)

  if (!text) {
    throw new Error('The model returned an empty response. Try again.')
  }

  return {
    text,
    inferenceSource:
      source ?? (decision.target === 'on_device' ? 'on_device' : 'in_cloud'),
    decision,
    latencyMs,
    cloudModel,
  }
}
