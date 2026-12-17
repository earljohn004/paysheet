import { useState } from 'react'

interface Props {
  value: number
  onChange: (v: number) => void
  className?: string
  placeholder?: string
  ariaLabel?: string
}

/** A number box that lets you type freely and only commits valid numbers. */
export function NumInput({ value, onChange, className, placeholder = '0', ariaLabel }: Props) {
  // Text being typed while focused; null shows the committed value.
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? (value ? String(value) : '')

  return (
    <input
      className={`num ${className ?? ''}`}
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={(e) => {
        setDraft(text)
        e.currentTarget.select()
      }}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const raw = e.target.value
        setDraft(raw)
        const cleaned = raw.replace(/,/g, '').trim()
        if (cleaned === '' || cleaned === '-') return onChange(0)
        const n = Number(cleaned)
        if (Number.isFinite(n)) onChange(n)
      }}
    />
  )
}
