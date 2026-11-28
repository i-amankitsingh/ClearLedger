import { useState } from 'react'
import type { RoutingDecision } from '../types'
import { AlertIcon, CheckIcon, CloudIcon, ShieldIcon } from './icons'

interface PrivacyBadgeProps {
  decision: RoutingDecision
  hasDocument: boolean
}

export function PrivacyBadge({ decision, hasDocument }: PrivacyBadgeProps) {
  const [open, setOpen] = useState(false)

  if (!hasDocument) {
    return (
      <p className="privacy privacy--muted">
        Waiting for a document to plan the route.
      </p>
    )
  }

  if (decision.blocked) {
    return (
      <div className="privacy">
        <div className="privacy__line">
          <span className="privacy__badge is-blocked">
            <AlertIcon />
            Blocked
          </span>
        </div>
        <p className="privacy__blocked">{decision.blocked}</p>
      </div>
    )
  }

  const onDevice = decision.target === 'on_device'

  return (
    <div className="privacy">
      <div className="privacy__line">
        <span
          className={`privacy__badge ${onDevice ? 'is-private' : 'is-cloud'}`}
        >
          {onDevice ? <ShieldIcon /> : <CloudIcon />}
          {onDevice ? 'Runs on-device · private' : 'Runs in the cloud'}
        </span>
        <button
          type="button"
          className="link-button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
        >
          {open ? 'Hide details' : 'Why?'}
        </button>
      </div>

      {open && (
        <div className="privacy__details">
          <ul className="reason-list">
            {decision.reasons.map((reason) => (
              <li key={reason}>
                <CheckIcon />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
          {decision.warnings.length > 0 && (
            <ul className="warning-list">
              {decision.warnings.map((warning) => (
                <li key={warning}>
                  <AlertIcon />
                  <span>{warning}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
