import { useState } from 'react'
import styles from './month-nav.module.css'
import { cx } from '@/utils/cx'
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
    <div className={styles.monthNav} ref={ref}>
      <button className={styles.navArrow} aria-label="Previous month" onClick={() => onChange(addMonths(month, -1))}>
        ‹
      </button>
      <button
        className={styles.monthTitle}
        aria-expanded={open}
        onClick={() => {
          setYear(sel.year)
          setOpen((o) => !o)
        }}
      >
        {keyLabel(month)} <span className={styles.caret}>▾</span>
      </button>
      <button className={styles.navArrow} aria-label="Next month" onClick={() => onChange(addMonths(month, 1))}>
        ›
      </button>

      {open && (
        <div className={cx('popover', styles.picker)} role="dialog" aria-label="Pick a month">
          <div className={styles.pickerHead}>
            <button className={cx(styles.navArrow, styles.small)} aria-label="Previous year" onClick={() => setYear((y) => y - 1)}>
              ‹
            </button>
            <strong>{year}</strong>
            <button className={cx(styles.navArrow, styles.small)} aria-label="Next year" onClick={() => setYear((y) => y + 1)}>
              ›
            </button>
          </div>
          <div className={styles.pickerGrid}>
            {MONTH_NAMES.map((name, i) => {
              const k = toKey(year, i)
              const cls = cx(
                styles.pm,
                k === month && styles.selected,
                k === today && styles.today,
                known.includes(k) && styles.hasData,
              )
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
              <span className={styles.legendDot} /> has bills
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
