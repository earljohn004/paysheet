import styles from '../bills.module.css'
import { cx } from '@/utils/cx'
import { ChevronIcon } from '@/components/icons'
import { NumInput } from '@/components/num-input'
import { cardInstallments, groupRowIds, isPaid, monthRate, rowAmount, setAmount, setPaid, toSgd } from '@/lib/state'
import { curSymbol, fmt, fmtSgd } from '@/utils/format'
import type { Group, MonthKey, TrackerState, Update } from '@/types/tracker'
import { isVirtual } from '@/types/tracker'

export type Filter = 'all' | 'pending' | 'paid'

export function GroupCard(props: {
  s: TrackerState
  month: MonthKey
  group: Group
  filter: Filter
  update: Update
  openInstallments: () => void
}) {
  const { s, month, group, update, filter } = props
  const cur = group.currency
  const ids = groupRowIds(s, month, group.id)
  const total = ids.reduce((a, id) => a + rowAmount(s, month, id), 0)
  const visible = ids.filter((id) => {
    const paid = isPaid(s, month, id)
    if (filter === 'paid') return paid
    if (filter === 'pending') return !paid && rowAmount(s, month, id) !== 0
    return true
  })

  const togglePaid = (id: string) => update((d) => setPaid(d, month, id, !isPaid(s, month, id)))

  const allPaid = ids.length > 0 && ids.every((id) => isPaid(s, month, id) || rowAmount(s, month, id) === 0)

  return (
    <div className={cx('card', styles.section)}>
      <div className={styles.sectionHead}>
        <div>
          <span className={styles.sectionName}>{group.name}</span>
          <span className="cur-tag">{cur}</span>
        </div>
        <span className={styles.sectionTotal}>
          {fmt(total, cur)}
          {cur === 'PHP' && <small> · {fmtSgd(toSgd(total, 'PHP', monthRate(s, month)))}</small>}
        </span>
      </div>

      {ids.length === 0 && <p className={styles.empty}>No bills in this group yet.</p>}
      {ids.length > 0 && visible.length === 0 && (
        <p className={styles.empty}>{filter === 'paid' ? 'Nothing paid here yet.' : 'All paid here.'}</p>
      )}

      <ul className={styles.bills}>
        {visible.map((id) => {
          const virtual = isVirtual(id)
          const row = s.rows.find((r) => r.id === id)
          const isCard = virtual || row?.mode === 'card'
          const amt = rowAmount(s, month, id)
          const paid = isPaid(s, month, id)
          let note = ''
          if (virtual) note = 'Installments with no card'
          else if (row?.mode === 'card') {
            const n = cardInstallments(s, month, id).length
            note = n ? `${n} installment${n > 1 ? 's' : ''}` : 'No installments'
          } else if (row?.mode === 'fixed') {
            note = amt !== row.defaultAmount ? 'Changed this month' : 'Every month'
          }
          if (row?.archived) note = [note, 'removed from Settings'].filter(Boolean).join(', ')
          const status = paid ? 'Paid' : amt ? 'To pay' : 'No amount yet'
          const sub = [status, note, cur === 'PHP' && amt !== 0 ? fmtSgd(toSgd(amt, 'PHP', monthRate(s, month))) : '']
            .filter(Boolean)
            .join(' · ')
          return (
            <li key={id} className={cx(styles.bill, paid && styles.paid, !paid && !amt && styles.idle)}>
              <button className={styles.billToggle} role="checkbox" aria-checked={paid} onClick={() => togglePaid(id)}>
                <span className={styles.check} aria-hidden>
                  <svg viewBox="0 0 24 24">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
                <span className={styles.billText}>
                  <span className={styles.billName}>{virtual ? 'Other installments' : row?.label}</span>
                  <span className={styles.billSub}>{sub}</span>
                </span>
              </button>
              {isCard ? (
                <button className={cx('amount', styles.ro, styles.linkAmt)} onClick={props.openInstallments} title="Open Installments">
                  {fmt(amt, cur)}
                  <ChevronIcon className={styles.go} />
                </button>
              ) : (
                <label className="amount">
                  <span className="cur">{curSymbol(cur)}</span>
                  <NumInput
                    value={amt}
                    ariaLabel={`${row?.label} amount`}
                    onChange={(v) => update((d) => setAmount(d, month, id, v))}
                  />
                </label>
              )}
            </li>
          )
        })}
      </ul>

      {ids.length > 0 && !allPaid && (
        <div className={styles.markAll}>
          <button
            className="pill"
            onClick={() =>
              update((d) => {
                for (const id of ids) if (rowAmount(s, month, id) !== 0) setPaid(d, month, id, true)
              })
            }
          >
            Mark all paid
          </button>
        </div>
      )}
    </div>
  )
}
