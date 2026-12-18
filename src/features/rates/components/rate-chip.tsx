import { useState } from 'react'
import styles from './rate-chip.module.css'
import { NumInput } from '@/components/num-input'
import { useClickOutside } from '@/hooks/use-click-outside'
import { cx } from '@/utils/cx'

export type RateStatus = 'loading' | 'live' | 'manual' | 'failed'

export function RateChip(props: { rate: number; status: RateStatus; onChange: (v: number) => void; onLive: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false))
  const note = {
    loading: 'Getting live rate…',
    live: 'Live rate',
    manual: 'Your rate',
    failed: 'Live rate unavailable',
  }[props.status]
  return (
    <div className={styles.rate} ref={ref}>
      <button className={styles.chip} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className={cx(styles.dotStatus, styles[props.status])} />
        S$1 = ₱{props.rate.toLocaleString('en-US', { maximumFractionDigits: 4 })}
      </button>
      {open && (
        <div className={cx('popover', styles.ratePop)}>
          <label className="field">
            <span>1 SGD in PHP</span>
            <NumInput value={props.rate} onChange={props.onChange} ariaLabel="PHP per SGD" />
          </label>
          <div className="row-between">
            <span className="muted small">{note}</span>
            <button className="link" onClick={props.onLive}>
              Use live rate
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
