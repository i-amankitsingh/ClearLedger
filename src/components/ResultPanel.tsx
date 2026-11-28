import { useState } from 'react'
import type { RunState } from '../types'
import { Markdown } from './Markdown'
import { RouteBadge } from './Badge'
import {
  AlertIcon,
  CheckIcon,
  CopyIcon,
  LockIcon,
  RefreshIcon,
  SparkIcon,
} from './icons'

interface ResultPanelProps {
  run: RunState
  cloudModel: string
  onRetry: () => void
}

function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return ''
  if (ms < 1000) return `${Math.max(1, Math.round(ms))} ms`
  return `${(ms / 1000).toFixed(1)} s`
}

function DownloadProgress({ progress }: { progress: number }) {
  return (
    <div className="download-progress">
      <div className="download-progress__track">
        <div
          className="download-progress__fill"
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>
      <span>
        Downloading the on-device model — {Math.round(progress * 100)}%
      </span>
    </div>
  )
}

export function ResultPanel({ run, cloudModel, onRetry }: ResultPanelProps) {
  const [copied, setCopied] = useState(false)

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  if (run.status === 'idle') {
    return (
      <section className="result result--empty">
        <div className="result__empty-visual">
          <SparkIcon />
        </div>
        <span className="eyebrow">Analysis</span>
        <h3>Clear answers, not raw text</h3>
        <p>
          Run an analysis to get a plain-language summary, the numbers that
          matter, and a short list of what to check next.
        </p>
        <ul className="empty-points">
          <li>
            <CheckIcon />
            <span>
              <strong>Structured summary</strong> — clear sections instead of a
              wall of text.
            </span>
          </li>
          <li>
            <AlertIcon />
            <span>
              <strong>Flags and risks</strong> — unusual charges and
              concentration.
            </span>
          </li>
          <li>
            <LockIcon />
            <span>
              <strong>Private by default</strong> — on-device when the document
              fits.
            </span>
          </li>
        </ul>
      </section>
    )
  }

  if (run.status === 'running') {
    const onDevice = run.decision.target === 'on_device'
    const hasText = run.partialText.trim().length > 0

    return (
      <section
        className={`result result--running${hasText ? ' result--streaming' : ''}`}
        aria-busy="true"
      >
        <div className="result__head">
          <div className="result__head-left">
            <RouteBadge
              source={
                run.inferenceSource ?? (onDevice ? 'on_device' : 'in_cloud')
              }
              cloudModel={cloudModel}
              planned={run.decision.target}
              compact
              running
            />
          </div>
          <span className="stream-status">
            {hasText ? (
              <span className="stream-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            ) : (
              <span className="spinner spinner--small" aria-hidden="true" />
            )}
            {hasText ? 'Writing' : 'Starting'}
          </span>
        </div>

        {hasText ? (
          <Markdown text={run.partialText} streaming />
        ) : (
          <>
            <div className="thinking">
              <span className="thinking__mark">
                <SparkIcon />
              </span>
              <div>
                <h3>
                  {onDevice
                    ? 'Thinking on this device…'
                    : 'Thinking in the cloud…'}
                </h3>
                <p>
                  {onDevice
                    ? 'Gemini Nano is reading the document locally. Nothing is uploaded.'
                    : 'The document is being sent to the Gemini API for analysis.'}
                </p>
              </div>
            </div>
            <div className="skeleton" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </>
        )}

        {run.progress !== null && <DownloadProgress progress={run.progress} />}
      </section>
    )
  }

  if (run.status === 'error') {
    return (
      <section className="result result--error" role="alert">
        <div className="result__error-head">
          <span className="result__error-mark">
            <AlertIcon />
          </span>
          <div>
            <h3>Couldn’t finish that analysis</h3>
            <p>{run.message}</p>
          </div>
        </div>
        {run.decision && (
          <p className="result__error-meta">
            Planned route:{' '}
            {run.decision.target === 'on_device' ? 'on-device' : 'cloud'}.
          </p>
        )}
        <button type="button" className="secondary-button" onClick={onRetry}>
          <RefreshIcon />
          Try again
        </button>
      </section>
    )
  }

  const { result } = run
  const planned = result.decision.target
  const fellBack =
    planned === 'on_device' && result.inferenceSource === 'in_cloud'
  const latency = formatLatency(result.latencyMs)

  return (
    <section className="result result--done" aria-live="polite">
      <div className="result__head">
        <div className="result__head-left">
          <RouteBadge
            source={result.inferenceSource}
            cloudModel={cloudModel}
            planned={planned}
          />
          {latency && (
            <span className="result__latency" title="Time to complete">
              {latency}
            </span>
          )}
        </div>
        <div className="result__actions">
          <button
            type="button"
            className="icon-button"
            onClick={onRetry}
            aria-label="Run the analysis again"
            title="Run again"
          >
            <RefreshIcon />
          </button>
          <button
            type="button"
            className="ghost-button"
            onClick={() => void copy(result.text)}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      {fellBack && (
        <div className="fallback-note">
          <AlertIcon />
          <span>
            Planned on-device, but the SDK used the cloud instead. The on-device
            model may not have been ready. Prepare the model and try again for a
            private run.
          </span>
        </div>
      )}

      <Markdown text={result.text} />

      <p className="result__disclaimer">
        AI-generated explanation. Verify important details with the provider.
      </p>
    </section>
  )
}
