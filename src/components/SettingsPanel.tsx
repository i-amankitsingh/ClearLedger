import { useEffect, useRef } from 'react'
import type { AppCheckMode, DeviceStatus, RoutingMode } from '../types'
import { MODES, modeById } from '../lib/tasks'
import {
  CloseIcon,
  CloudIcon,
  DownloadIcon,
  InfoIcon,
  RefreshIcon,
  SettingsIcon,
  ShieldIcon,
} from './icons'

interface SettingsPanelProps {
  open: boolean
  onClose: () => void
  mode: RoutingMode
  onModeChange: (mode: RoutingMode) => void
  device: DeviceStatus
  online: boolean
  appCheckMode: AppCheckMode
  firebaseReady: boolean
  preparing: boolean
  progress: number | null
  onPrepare: () => void
  onRefreshDevice: () => void
}

type Tone = 'ok' | 'warn' | 'bad' | 'neutral'

function deviceStatus(device: DeviceStatus): { value: string; tone: Tone } {
  switch (device.state) {
    case 'available':
      return { value: 'Ready', tone: 'ok' }
    case 'downloadable':
      return { value: 'Needs download', tone: 'warn' }
    case 'downloading':
      return { value: 'Downloading', tone: 'warn' }
    case 'checking':
      return { value: 'Checking', tone: 'neutral' }
    default:
      return { value: 'Unavailable', tone: 'bad' }
  }
}

function appCheckStatus(mode: AppCheckMode): { value: string; tone: Tone } {
  switch (mode) {
    case 'recaptcha':
      return { value: 'reCAPTCHA', tone: 'ok' }
    case 'debug':
      return { value: 'Debug token', tone: 'warn' }
    case 'off':
      return { value: 'Off', tone: 'bad' }
    default:
      return { value: 'Not set', tone: 'neutral' }
  }
}

export function SettingsPanel({
  open,
  onClose,
  mode,
  onModeChange,
  device,
  online,
  appCheckMode,
  firebaseReady,
  preparing,
  progress,
  onPrepare,
  onRefreshDevice,
}: SettingsPanelProps) {
  const panel = useRef<HTMLElement>(null)
  const closeHandler = useRef(onClose)

  useEffect(() => {
    closeHandler.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeHandler.current()
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    panel.current?.focus()

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (!open) return null

  const deviceInfo = deviceStatus(device)
  const appCheckInfo = appCheckStatus(appCheckMode)
  const forceOnDevice = mode === 'on_device'
  const canPrepare =
    device.state === 'downloadable' || device.state === 'downloading'

  return (
    <div className="settings-layer">
      <button
        type="button"
        className="settings-backdrop"
        aria-label="Close settings"
        onClick={onClose}
      />
      <section
        ref={panel}
        tabIndex={-1}
        className="settings"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <div className="settings__head">
          <div className="settings__title">
            <span className="settings__mark">
              <SettingsIcon />
            </span>
            <div>
              <span className="eyebrow">Preferences</span>
              <h2 id="settings-title">Settings</h2>
            </div>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close settings"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="settings__group">
          <div className="settings__group-title">
            <ShieldIcon />
            <span>Processing route</span>
          </div>
          <div
            className="segmented segmented--modes"
            role="tablist"
            aria-label="Routing mode"
          >
            {MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={mode === item.id}
                className={`segment ${mode === item.id ? 'is-active' : ''}`}
                onClick={() => onModeChange(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="control-hint">{modeById(mode).hint}</p>

          <div className="settings__row settings__row--toggle">
            <div>
              <span className="settings__toggle-label">Force on-device only</span>
              <span className="settings__toggle-hint">
                Never upload this document
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={forceOnDevice}
              aria-label="Force on-device only"
              className={`switch ${forceOnDevice ? 'is-on' : ''}`}
              onClick={() =>
                onModeChange(forceOnDevice ? 'auto' : 'on_device')
              }
            >
              <span className="switch__thumb" />
            </button>
          </div>

          <div className="privacy-note">
            <ShieldIcon />
            <p>
              <strong>
                On-device mode keeps your data private in the browser.
              </strong>{' '}
              Gemini Nano reads the text on this device and nothing is uploaded.
              Cloud mode sends the document to Google’s Gemini API instead.
            </p>
          </div>
        </div>

        <div className="settings__group">
          <div className="settings__group-title">
            <DownloadIcon />
            <span>On-device model</span>
          </div>
          <div className="settings__row">
            <span>Gemini Nano</span>
            <span className={`inline-status inline-status--${deviceInfo.tone}`}>
              <span className="dot" />
              {deviceInfo.value}
            </span>
          </div>
          <p className="control-hint">{device.detail}</p>
          <div className="settings__actions">
            {canPrepare && (
              <button
                type="button"
                className="secondary-button"
                onClick={onPrepare}
                disabled={!firebaseReady || preparing}
              >
                <DownloadIcon />
                {preparing
                  ? 'Preparing…'
                  : device.state === 'downloading'
                    ? 'Wait for download'
                    : 'Prepare model'}
              </button>
            )}
            <button
              type="button"
              className="ghost-button"
              onClick={onRefreshDevice}
            >
              <RefreshIcon />
              Re-check
            </button>
          </div>
          {progress !== null && (
            <div className="download-progress">
              <div className="download-progress__track">
                <div
                  className="download-progress__fill"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
              <span>{Math.round(progress * 100)}% downloaded</span>
            </div>
          )}
        </div>

        <div className="settings__group">
          <div className="settings__group-title">
            <CloudIcon />
            <span>Environment</span>
          </div>
          <div className="settings__row">
            <span>Network</span>
            <span
              className={`inline-status inline-status--${online ? 'ok' : 'warn'}`}
            >
              <span className="dot" />
              {online ? 'Online' : 'Offline'}
            </span>
          </div>
          <div className="settings__row">
            <span>App Check</span>
            <span
              className={`inline-status inline-status--${appCheckInfo.tone}`}
            >
              <span className="dot" />
              {appCheckInfo.value}
            </span>
          </div>
          <div className="settings__row">
            <span>Firebase</span>
            <span
              className={`inline-status inline-status--${firebaseReady ? 'ok' : 'bad'}`}
            >
              <span className="dot" />
              {firebaseReady ? 'Configured' : 'Missing config'}
            </span>
          </div>
        </div>

        <p className="settings__foot">
          <InfoIcon />
          Changes apply to your next analysis.
        </p>
      </section>
    </div>
  )
}
