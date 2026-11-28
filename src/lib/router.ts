import { InferenceMode } from 'firebase/ai'
import type { RoutingDecision, RoutingInput } from '../types'

export const ON_DEVICE_MAX_TOKENS = 9_216
export const ON_DEVICE_TOKEN_BUDGET = 7_000
export const ON_DEVICE_MAX_CHARS = 16_000

const TOKENS_PER_CHAR = 0.25

export function estimateTokens(text: string): number {
  return Math.ceil(text.length * TOKENS_PER_CHAR)
}

export function routeRequest(input: RoutingInput): RoutingDecision {
  const secondary = input.secondary?.trim() ?? ''
  const combined = [input.primary, secondary].filter(Boolean).join('\n')
  const estimatedTokens = estimateTokens(combined)
  const tooLong =
    estimatedTokens > ON_DEVICE_TOKEN_BUDGET ||
    combined.length > ON_DEVICE_MAX_CHARS
  const isMultiDocument = input.task === 'compare'
  const deviceReady = input.device.state === 'available'
  const deviceMaybeReady =
    input.device.state === 'downloadable' ||
    input.device.state === 'downloading' ||
    input.device.state === 'checking'

  const cloud = (
    reasons: string[],
    warnings: string[] = [],
    blocked?: string,
  ): RoutingDecision => ({
    target: 'cloud',
    firebaseMode: InferenceMode.ONLY_IN_CLOUD,
    estimatedTokens,
    reasons,
    warnings: [
      'The document text is sent to Google’s Gemini API for this request.',
      ...warnings,
    ],
    blocked,
  })

  const onDevice = (
    reasons: string[],
    warnings: string[] = [],
    blocked?: string,
    forceOnly = false,
  ): RoutingDecision => ({
    target: 'on_device',
    firebaseMode: forceOnly
      ? InferenceMode.ONLY_ON_DEVICE
      : InferenceMode.PREFER_ON_DEVICE,
    estimatedTokens,
    reasons,
    warnings,
    blocked,
  })

  if (input.mode === 'on_device') {
    if (input.task === 'compare') {
      return onDevice(
        [
          'Comparing two documents needs the cloud’s larger context window.',
        ],
        [],
        'This comparison cannot run on-device. Switch routing to Auto or Cloud.',
        true,
      )
    }
    if (!deviceReady && !deviceMaybeReady) {
      return onDevice(
        ['You chose on-device only.'],
        [],
        `${input.device.detail} Switch to Auto or Cloud routing, or prepare the model first.`,
        true,
      )
    }
    if (tooLong) {
      return onDevice(
        [
          'You chose on-device only, but this document is too large for Gemini Nano.',
          `About ${estimatedTokens.toLocaleString()} tokens exceeds the ${ON_DEVICE_TOKEN_BUDGET.toLocaleString()}-token budget (hard limit ${ON_DEVICE_MAX_TOKENS.toLocaleString()}).`,
        ],
        [],
        'Shorten the document, or switch routing to Auto or Cloud.',
        true,
      )
    }
    return onDevice(
      [
        'You chose on-device only: no document text leaves this device.',
        deviceReady
          ? 'Gemini Nano is ready, so this runs fully locally.'
          : 'Gemini Nano is not fully ready yet; this request may wait for the model to finish downloading.',
        estimatedTokens <= ON_DEVICE_TOKEN_BUDGET
          ? `About ${estimatedTokens.toLocaleString()} tokens fits the ${ON_DEVICE_TOKEN_BUDGET.toLocaleString()}-token on-device budget.`
          : `About ${estimatedTokens.toLocaleString()} tokens is above the safe on-device budget of ${ON_DEVICE_TOKEN_BUDGET.toLocaleString()}.`,
      ],
      input.online
        ? []
        : ['You are offline. On-device inference still works once the model is ready.'],
      undefined,
      true,
    )
  }

  if (input.mode === 'cloud') {
    return cloud(
      ['You chose cloud only.'],
      [],
      input.online
        ? undefined
        : 'Cloud inference needs a network connection. Connect to the internet or switch to Auto routing.',
    )
  }

  if (!combined.trim()) {
    return cloud([
      'Paste a document to see the routing decision.',
    ])
  }

  if (isMultiDocument) {
    return cloud([
      'Comparing two documents needs a larger context window than the on-device model offers.',
      'This is a deliberate escalation to the cloud so each document can be read in full.',
    ])
  }

  if (tooLong) {
    return cloud([
      `This document is about ${estimatedTokens.toLocaleString()} tokens, above the ${ON_DEVICE_TOKEN_BUDGET.toLocaleString()}-token on-device budget (Gemini Nano’s hard limit is ${ON_DEVICE_MAX_TOKENS.toLocaleString()}).`,
      'The cloud model has the context window to read the whole document.',
    ])
  }

  if (deviceReady) {
    return onDevice(
      [
        'Private-first routing: this is a short, single-turn task that Gemini Nano handles well.',
        `About ${estimatedTokens.toLocaleString()} tokens fits comfortably inside the ${ON_DEVICE_TOKEN_BUDGET.toLocaleString()}-token on-device budget.`,
        input.online
          ? 'Financial text stays on this device. Only on-device inference is used when available.'
          : 'You are offline, so Gemini Nano keeps the feature working with no network round-trip.',
      ],
      [],
      undefined,
      !input.online,
    )
  }

  if (
    !input.online &&
    (input.device.state === 'downloadable' ||
      input.device.state === 'downloading')
  ) {
    return onDevice(
      ['This document fits on-device, but Gemini Nano is not ready yet.'],
      [],
      'You are offline and the on-device model still needs a download. Connect once to finish preparing it, then this will run privately offline.',
      true,
    )
  }

  if (input.device.state === 'downloadable' || input.device.state === 'downloading') {
    return onDevice(
      [
        'This document is small enough for Gemini Nano.',
        'The model is still downloading, so this run may fall back to the cloud while it finishes.',
      ],
      [
        'Prepare the on-device model first if you want a guaranteed “ran on-device” badge.',
      ],
    )
  }

  if (input.device.state === 'checking') {
    return onDevice(
      ['Checking whether Gemini Nano is ready on this device.'],
      ['If the on-device model is not available, the SDK falls back to the cloud automatically.'],
    )
  }

  return cloud([
    `This device cannot run Gemini Nano: ${input.device.detail}`,
    'The cloud model keeps the feature available.',
  ])
}
