import { useState, type ReactNode } from 'react'

export interface ChipOption<T> {
  value: T
  label: ReactNode
  swatch?: string
}

interface Props<T> {
  options: ChipOption<T>[]
  value: T | null
  onChange: (v: T | null) => void
  /** Tapping the selected chip clears it. */
  allowClear?: boolean
  /** Shows a "+ new" chip that lets you type a value (subcategory, brand). */
  onAddNew?: (text: string) => void
  scroll?: boolean
  label?: string
}

export function Chips<T extends string | number>({ options, value, onChange, allowClear, onAddNew, scroll, label }: Props<T>) {
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')

  const commit = () => {
    const t = text.trim()
    if (t && onAddNew) onAddNew(t)
    setText('')
    setAdding(false)
  }

  return (
    <div className={scroll ? 'chips chips--scroll' : 'chips'} role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            className={on ? 'chip chip--on' : 'chip'}
            onClick={() => onChange(on && allowClear ? null : o.value)}
          >
            {o.swatch && <span className="swatch" style={{ background: o.swatch }} />}
            {o.label}
          </button>
        )
      })}
      {onAddNew &&
        (adding ? (
          <span className="chip-new">
            <input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  commit()
                } else if (e.key === 'Escape') setAdding(false)
              }}
              onBlur={commit}
              placeholder="Type, then Enter"
            />
          </span>
        ) : (
          <button type="button" className="chip chip--add" onClick={() => setAdding(true)}>
            + new
          </button>
        ))}
    </div>
  )
}
