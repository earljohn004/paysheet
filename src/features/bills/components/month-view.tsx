import styles from '../bills.module.css'
import { cx } from '@/utils/cx'
import { useState } from 'react'
import { NumInput } from '@/components/num-input'
import { GroupCard, type Filter } from './group-card'
import { monthSummary, visibleGroups, visibleSections } from '@/lib/state'
import { fmtSgd } from '@/utils/format'
import type { MonthKey, TrackerState, Update } from '@/types/tracker'

export function MonthView(props: {
  s: TrackerState
  month: MonthKey
  update: Update
  openInstallments: () => void
  openSettings: () => void
}) {
  const { s, month, update } = props
  const [filter, setFilter] = useState<Filter>('all')
  const m = s.months[month]
  const sum = monthSummary(s, month)
  const shownGroups = visibleGroups(s, month)
  if (!m) return null
  const pctPaid = sum.bills > 0 ? Math.min(100, (sum.paid / sum.bills) * 100) : 0

  return (
    <main>
      <section className={cx('card', styles.hero)}>
        <div className={cx(styles.heroNet, sum.net < 0 && styles.neg)}>
          <span className="stat-label">Net</span>
          <span className={styles.heroValue}>{fmtSgd(sum.net)}</span>
          <span className={styles.statSub}>{(sum.pct * 100).toFixed(2)}% of income</span>
        </div>
        <div className={styles.heroSide}>
          <div className={styles.heroFig}>
            <span className="stat-label">Income</span>
            <div className="stat-input">
              <span>S$</span>
              <NumInput
                value={sum.income}
                ariaLabel="Income in SGD"
                onChange={(v) =>
                  update((d) => {
                    d.months[month].income = v
                  })
                }
              />
            </div>
          </div>
          <div className={styles.heroFig}>
            <span className="stat-label">Expenses</span>
            <span className="stat-value">{fmtSgd(sum.expenses)}</span>
            {m.adjustment !== 0 && <span className={styles.statSub}>incl. adjustment {fmtSgd(m.adjustment)}</span>}
          </div>
        </div>
        <div className={styles.heroProgress}>
          <div className="row-between">
            <strong>
              {sum.paidCount} of {sum.count} bills paid
            </strong>
            <span className="muted">{fmtSgd(sum.bills - sum.paid)} left to pay</span>
          </div>
          <div className="bar" aria-hidden>
            <div className="bar-fill" style={{ width: `${pctPaid}%` }} />
          </div>
        </div>
      </section>

      <div className={cx('row-between', styles.filterRow)}>
        <div className="segmented" role="radiogroup" aria-label="Show">
          {(['all', 'pending', 'paid'] as Filter[]).map((f) => (
            <button key={f} role="radio" aria-checked={filter === f} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : f === 'pending' ? 'To pay' : 'Paid'}
            </button>
          ))}
        </div>
        <button className="pill" onClick={props.openSettings}>
          Edit groups
        </button>
      </div>

      {visibleSections(s, month).map((sec) => {
        const groups = shownGroups.filter((g) => g.sectionId === sec.id)
        const total = groups.reduce((a, g) => a + (sum.t[g.id]?.sgd ?? 0), 0)
        return (
          <section key={sec.id} className={styles.group}>
            <div className={styles.groupHead}>
              <h2>{sec.name}</h2>
              <span className={styles.groupTotal}>{fmtSgd(total)}</span>
            </div>
            {groups.length === 0 && (
              <div className="row-between">
                <p className="muted small">No groups yet. Add one in Settings.</p>
                <button className="pill" onClick={props.openSettings}>
                  Open Settings
                </button>
              </div>
            )}
            {groups.map((g) => (
              <GroupCard
                key={g.id}
                s={s}
                month={month}
                group={g}
                filter={filter}
                update={update}
                openInstallments={props.openInstallments}
              />
            ))}
          </section>
        )
      })}

      <section className={cx('card', styles.adjust)}>
        <div>
          <strong>Adjustments</strong>
          <p className="muted small">Added to this month's expenses. Use a minus to take away.</p>
        </div>
        <div className="stat-input">
          <span>S$</span>
          <NumInput
            value={m.adjustment}
            ariaLabel="Adjustment in SGD"
            onChange={(v) =>
              update((d) => {
                d.months[month].adjustment = v
              })
            }
          />
        </div>
      </section>
    </main>
  )
}
