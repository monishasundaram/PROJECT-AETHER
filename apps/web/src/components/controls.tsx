import { useEffect, useState } from 'react'

interface ToggleProps {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
  hint?: string
}

export function Toggle({ label, checked, onChange, hint }: ToggleProps) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
      {hint && <em className="muted">{hint}</em>}
    </label>
  )
}

interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  format?: (v: number) => string
  onChange: (v: number) => void
}

export function Slider({ label, value, min, max, step, format, onChange }: SliderProps) {
  return (
    <label className="field">
      <span>
        {label} · {format ? format(value) : value.toFixed(2)}
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

interface SelectProps<T extends string> {
  label: string
  value: T
  options: ReadonlyArray<readonly [T, string]>
  onChange: (v: T) => void
}

export function Select<T extends string>({ label, value, options, onChange }: SelectProps<T>) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

interface ConfirmButtonProps {
  label: string
  confirmLabel?: string
  /** When false the first click acts immediately. */
  needsConfirm?: boolean
  disabled?: boolean
  onConfirm: () => void
}

/** A button that needs a second click within 3 seconds, so destructive actions are never one click. */
export function ConfirmButton({ label, confirmLabel = 'Confirm?', needsConfirm = true, disabled, onConfirm }: ConfirmButtonProps) {
  const [armed, setArmed] = useState(false)

  useEffect(() => {
    if (!armed) return
    const id = setTimeout(() => setArmed(false), 3000)
    return () => clearTimeout(id)
  }, [armed])

  return (
    <button
      disabled={disabled}
      className={armed ? 'danger' : ''}
      onClick={() => {
        if (!needsConfirm || armed) {
          setArmed(false)
          onConfirm()
        } else {
          setArmed(true)
        }
      }}
    >
      {armed ? confirmLabel : label}
    </button>
  )
}