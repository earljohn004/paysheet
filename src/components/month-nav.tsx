import { useState } from 'react'
import { useClickOutside } from '@/hooks/use-click-outside'
import { MONTH_NAMES, addMonths, currentKey, fromKey, keyLabel, toKey } from '@/lib/state'
import type { MonthKey } from '@/types/tracker'

export function MonthNav({ month, known, onChange }: { month: MonthKey; known: string[]; onChange: (k: MonthKey) => void }) {
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(fromKey(month).year)
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false))
  const sel = fromKey(month)
  const today = currentKey()

  return (
    <div className="month-nav" ref={ref}>
      <button className="nav-arrow" aria-label="Previous month" onClick={() => onChange(addMonths(month, -1))}>
        ‹
      </button>
      <button
        className="month-title"
        aria-expanded={open}
        onClick={() => {
          setYear(sel.year)
          setOpen((o) => !o)
        }}
      >
        {keyLabel(month)} <span className="caret">▾</span>
      </button>
      <button className="nav-arrow" aria-label="Next month" onClick={() => onChange(addMonths(month, 1))}>
        ›
      </button>

      {open && (
        <div className="popover picker" role="dialog" aria-label="Pick a month">
          <div className="picker-head">
            <button className="nav-arrow small" aria-label="Previous year" onClick={() => setYear((y) => y - 1)}>
              ‹
            </button>
            <strong>{year}</strong>
            <button className="nav-arrow small" aria-label="Next year" onClick={() => setYear((y) => y + 1)}>
              ›
            </button>
          </div>
          <div className="picker-grid">
            {MONTH_NAMES.map((name, i) => {
              const k = toKey(year, i)
              const cls = [
                'pm',
                k === month ? 'selected' : '',
                k === today ? 'today' : '',
                known.includes(k) ? 'has-data' : '',
              ].join(' ')
              return (
                <button
                  key={name}
                  className={cls}
                  onClick={() => {
                    onChange(k)
                    setOpen(false)
                  }}
                >
                  {name.slice(0, 3)}
                </button>
              )
            })}
          </div>
          <div className="row-between">
            <span className="muted small">
              <span className="legend-dot" /> has bills
            </span>
            <button
              className="link"
              onClick={() => {
                onChange(today)
                setOpen(false)
              }}
            >
              This month
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
