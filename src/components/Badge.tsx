import type { InferenceTarget } from '../types'
import { CloudIcon, ShieldIcon } from './icons'

interface RouteBadgeProps {
  source: 'on_device' | 'in_cloud'
  cloudModel: string
  planned?: InferenceTarget
  compact?: boolean
  running?: boolean
}

export function RouteBadge({
  source,
  cloudModel,
  planned,
  compact = false,
  running = false,
}: RouteBadgeProps) {
  const onDevice = source === 'on_device'
  const fellBack = planned === 'on_device' && source === 'in_cloud'

  const label = onDevice
    ? running
      ? 'Running on-device'
      : 'Ran on-device'
    : running
      ? 'Running in cloud'
      : 'Ran in cloud'

  return (
    <span
      className={[
        'route-badge',
        onDevice ? 'route-badge--device' : 'route-badge--cloud',
        compact ? 'route-badge--compact' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      title={
        onDevice
          ? 'Gemini Nano processed this text on this device.'
          : `${cloudModel} processed this document in the cloud.`
      }
    >
      <span className="route-badge__icon">
        {onDevice ? <ShieldIcon /> : <CloudIcon />}
      </span>
      <span className="route-badge__title">{label}</span>
      {fellBack && <span className="route-badge__flag">Fallback</span>}
    </span>
  )
}
