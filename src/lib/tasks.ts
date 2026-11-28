import type { RoutingMode, TaskId } from '../types'

export interface TaskOption {
  id: TaskId
  label: string
  hint: string
}

export const TASKS: TaskOption[] = [
  {
    id: 'explain',
    label: 'Explain',
    hint: 'A plain-language walkthrough of what the document says and why it matters.',
  },
  {
    id: 'unusual',
    label: 'Flag charges',
    hint: 'Find duplicate, unexpected, or high-risk charges and fees.',
  },
  {
    id: 'risk',
    label: 'Concentration',
    hint: 'Spot concentration and diversification risk in a portfolio.',
  },
  {
    id: 'compare',
    label: 'Compare',
    hint: 'Compare this document with a second one you paste in.',
  },
]

export interface ModeOption {
  id: RoutingMode
  label: string
  hint: string
}

export const MODES: ModeOption[] = [
  {
    id: 'auto',
    label: 'Auto',
    hint: 'Private-first: short, single documents stay on-device. Heavy work goes to the cloud.',
  },
  {
    id: 'on_device',
    label: 'On-device',
    hint: 'Force Gemini Nano. If it is unavailable, the request fails instead of uploading your text.',
  },
  {
    id: 'cloud',
    label: 'Cloud',
    hint: 'Force the cloud model, even when the document could run on-device.',
  },
]

export function taskById(id: TaskId): TaskOption {
  return TASKS.find((task) => task.id === id) ?? TASKS[0]
}

export function modeById(id: RoutingMode): ModeOption {
  return MODES.find((mode) => mode.id === id) ?? MODES[0]
}
