import { useEffect, useRef, useState } from 'react'
import styles from '../bills.module.css'
import { cx } from '@/utils/cx'
import { ChevronIcon } from '@/components/icons'
import { NumInput } from '@/components/num-input'
import { cardInstallments, dueLabel, groupRowIds, isPaid, monthRate, rowAmount, setAmount, setPaid, toSgd } from '@/lib/state'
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
  openInstallments: (cardFilter: string) => void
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

  const allPaid = ids.length > 0 && ids.every((id) => isPaid(s, month, id) || rowAmount(s, month, id) === 0)
  const [open, setOpen] = useState(false)
  // `paid` is the state the action applied; undo restores the opposite.
  const [undoable, setUndoable] = useState<{ ids: string[]; paid: boolean; label: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const collapsible = filter === 'all' && allPaid
  const collapsed = collapsible && !open

  const offer = (next: NonNullable<typeof undoable>) => {
    setUndoable(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setUndoable(null), 5000)
  }
  const togglePaid = (id: string) => {
    const wasPaid = isPaid(s, month, id)
    update((d) => setPaid(d, month, id, !wasPaid))
    if (wasPaid) {
      const name = isVirtual(id) ? 'Other installments' : s.rows.find((r) => r.id === id)?.label
      offer({ ids: [id], paid: false, label: `Unmarked ${name}` })
    } else {
      clearTimeout(timer.current)
      setUndoable(null)
    }
  }

  const markAll = () => {
    const changed = ids.filter((id) => rowAmount(s, month, id) !== 0 && !isPaid(s, month, id))
    if (!changed.length) return
    update((d) => {
      for (const id of changed) setPaid(d, month, id, true)
    })
    offer({ ids: changed, paid: true, label: `Marked ${changed.length} paid` })
  }
  const undo = () => {
    if (!undoable) return
    update((d) => {
      for (const id of undoable.ids) setPaid(d, month, id, !undoable.paid)
    })
    clearTimeout(timer.current)
    setUndoable(null)
  }

  const headContent = (
    <>
      <div>
        <span className={styles.sectionName}>{group.name}</span>
        <span className="cur-tag">{cur}</span>
        {collapsible && <span className={styles.allPaid}>All {ids.length} paid</span>}
      </div>
      <span className={styles.sectionTotal}>
        {fmt(total, cur)}
        {cur === 'PHP' && <small> · {fmtSgd(toSgd(total, 'PHP', monthRate(s, month)))}</small>}
        {collapsible && <ChevronIcon className={cx(styles.chev, open && styles.open)} />}
      </span>
    </>
  )

  return (
    <div className={cx('card', styles.section)}>
      {collapsible ? (
        <button className={cx(styles.sectionHead, styles.collapseHead)} aria-expanded={open} onClick={() => setOpen(!open)}>
          {headContent}
        </button>
      ) : (
        <div className={styles.sectionHead}>{headContent}</div>
      )}

      {!collapsed && ids.length === 0 && <p className={styles.empty}>No bills in this group yet.</p>}
      {!collapsed && ids.length > 0 && visible.length === 0 && (
        <p className={styles.empty}>{filter === 'paid' ? 'Nothing paid here yet.' : 'All paid here.'}</p>
      )}

      <ul className={styles.bills}>
        {(collapsed ? [] : visible).map((id) => {
          const virtual = isVirtual(id)
          const row = s.rows.find((r) => r.id === id)
          const isCard = virtual || row?.mode === 'card'
          const amt = rowAmount(s, month, id)
          const paid = isPaid(s, month, id)
          let note = ''
          if (virtual) note = 'Installments with no card'
          else if (row?.mode === 'fixed') {
            note = amt !== row.defaultAmount ? 'Changed this month' : 'Every month'
          }
          if (row?.archived) note = [note, 'removed from Settings'].filter(Boolean).join(', ')
          const instCount = row?.mode === 'card' ? cardInstallments(s, month, id).length : 0
          const sub = [!paid && !amt ? 'No amount yet' : '', note, cur === 'PHP' && amt !== 0 ? fmtSgd(toSgd(amt, 'PHP', monthRate(s, month))) : '']
            .filter(Boolean)
            .join(' · ')
          const due = dueLabel(row?.dueDay, month, new Date(), paid)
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
                  <span className={styles.billSub}>
                    {due.text && (
                      <span className={due.tone === 'soon' ? styles.dueSoon : due.tone === 'late' ? styles.dueLate : undefined}>
                        {due.text}
                      </span>
                    )}
                    {due.text && sub && ' · '}
                    {sub}
                  </span>
                </span>
              </button>
              {isCard ? (
                <button className={cx('amount', styles.ro, styles.linkAmt)} onClick={() => props.openInstallments(virtual ? '' : id)} title="Open Installments">
                  <span>{fmt(amt, cur)}</span>
                  <small className={styles.linkSub}>
                    {virtual ? 'Installments' : `${instCount} installment${instCount === 1 ? '' : 's'}`} ›
                  </small>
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

      {!collapsed && filter !== 'paid' && ids.length > 0 && !allPaid && (
        <div className={styles.markAll}>
          <button className="pill" onClick={markAll}>
            Mark all paid
          </button>
        </div>
      )}

      {undoable && (
        <div className={styles.undoBar} role="status">
          <span>{undoable.label}</span>
          <button className="pill" onClick={undo}>
            Undo
          </button>
        </div>
      )}
    </div>
  )
}
