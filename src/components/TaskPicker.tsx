import type { ComponentType, SVGProps } from 'react'
import { TASKS } from '../lib/tasks'
import type { TaskId } from '../types'
import { AlertIcon, CompareIcon, SparkIcon, TargetIcon } from './icons'

interface TaskPickerProps {
  value: TaskId
  onChange: (task: TaskId) => void
}

const ICONS: Record<TaskId, ComponentType<SVGProps<SVGSVGElement>>> = {
  explain: SparkIcon,
  unusual: AlertIcon,
  risk: TargetIcon,
  compare: CompareIcon,
}

export function TaskPicker({ value, onChange }: TaskPickerProps) {
  return (
    <div
      className="segmented"
      role="tablist"
      aria-label="What to do with the document"
    >
      {TASKS.map((task) => {
        const Icon = ICONS[task.id]
        return (
          <button
            key={task.id}
            type="button"
            role="tab"
            aria-selected={value === task.id}
            title={task.hint}
            className={`segment ${value === task.id ? 'is-active' : ''}`}
            onClick={() => onChange(task.id)}
          >
            <span className="segment__icon" aria-hidden="true">
              <Icon />
            </span>
            <span className="segment__label">{task.label}</span>
          </button>
        )
      })}
    </div>
  )
}
