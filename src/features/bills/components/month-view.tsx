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
  openInstallments: (cardFilter: string) => void
  openSettings: () => void
}) {
  const { s, month, update } = props
  const [filter, setFilter] = useState<Filter>('all')
  const m = s.months[month]
  const sum = monthSummary(s, month)
  const shownGroups = visibleGroups(s, month)
  if (!m) return null
  const hide = s.hideTotals
  const mask = 'S$ ••••'
  const pctPaid = sum.bills > 0 ? Math.min(100, (sum.paid / sum.bills) * 100) : 0

  return (
    <main>
      <section className={cx('card', styles.hero)}>
        <div className={cx(styles.heroNet, sum.net < 0 && styles.neg)}>
          <div className="row-between">
            <span className="stat-label">Net</span>
            <button
              className="pill"
              aria-pressed={hide}
              onClick={() =>
                update((d) => {
                  d.hideTotals = !d.hideTotals
                })
              }
            >
              {hide ? 'Show amounts' : 'Hide amounts'}
            </button>
          </div>
          <span className={styles.heroValue}>{hide ? mask : fmtSgd(sum.net)}</span>
          {!hide && <span className={styles.statSub}>{Math.round(sum.pct * 100)}% of income</span>}
        </div>
        <div className={styles.heroSide}>
          <div className={styles.heroFig}>
            <span className="stat-label">Income</span>
            {hide ? (
              <span className="stat-value">{mask}</span>
            ) : (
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
            )}
          </div>
          <div className={styles.heroFig}>
            <span className="stat-label">Expenses</span>
            <span className="stat-value">{hide ? mask : fmtSgd(sum.expenses)}</span>
            {!hide && (
              <label className={styles.adjustLine} title="A minus takes away from expenses">
                <span>Adjustment</span>
                <span className="stat-input">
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
                </span>
                <small>minus takes away</small>
              </label>
            )}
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
    </main>
  )
}
