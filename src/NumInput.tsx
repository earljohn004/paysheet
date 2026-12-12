import { useEffect, useState } from 'react'

interface Props {
  value: number
  onChange: (v: number) => void
  className?: string
  placeholder?: string
  ariaLabel?: string
}

/** A number box that lets you type freely and only commits valid numbers. */
export function NumInput({ value, onChange, className, placeholder = '0', ariaLabel }: Props) {
  const [text, setText] = useState(value ? String(value) : '')
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!focused) setText(value ? String(value) : '')
  }, [value, focused])

  return (
    <input
      className={`num ${className ?? ''}`}
      inputMode="decimal"
      value={text}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onFocus={(e) => {
        setFocused(true)
        e.currentTarget.select()
      }}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        const raw = e.target.value
        setText(raw)
        const cleaned = raw.replace(/,/g, '').trim()
        if (cleaned === '' || cleaned === '-') return onChange(0)
        const n = Number(cleaned)
        if (Number.isFinite(n)) onChange(n)
      }}
    />
  )
}
