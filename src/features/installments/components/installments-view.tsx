import styles from '../installments.module.css'
import { cx } from '@/utils/cx'
import { useState } from 'react'
import { ChevronIcon, TrashIcon } from '@/components/icons'
import { NumInput } from '@/components/num-input'
import { addMonths, cardRows, groupOf, installmentPayment, installmentTotal, shortLabel, uid } from '@/lib/state'
import { fmtPhp, fmtSgd } from '@/utils/format'
import type { Currency, Installment, MonthKey, TrackerState, Update } from '@/types/tracker'

export function InstallmentsView({ s, month, update }: { s: TrackerState; month: MonthKey; update: Update }) {
  const edit = (id: string, fn: (i: Installment) => void) =>
    update((d) => {
      const i = d.installments.find((x) => x.id === id)
      if (i) fn(i)
    })

  const cards = cardRows(s)
  const [open, setOpen] = useState<string | null>(null)
  const [cardFilter, setCardFilter] = useState<string>('all')
  // '' means "No card", same rule as the Card select.
  const keyOf = (i: Installment) => (cards.some((c) => c.id === i.cardRowId) ? i.cardRowId : '')
  const options = [
    { key: 'all', label: 'All', n: s.installments.length },
    ...cards
      .map((c) => ({ key: c.id, label: c.label, n: s.installments.filter((i) => keyOf(i) === c.id).length }))
      .filter((o) => o.n > 0),
  ]
  const noCardCount = s.installments.filter((i) => keyOf(i) === '').length
  if (noCardCount > 0) options.push({ key: '', label: 'No card', n: noCardCount })
  const filterKey = options.some((o) => o.key === cardFilter) ? cardFilter : 'all'
  const shown = filterKey === 'all' ? s.installments : s.installments.filter((i) => keyOf(i) === filterKey)
  const active = shown.filter((i) => installmentPayment(i, month) !== null)
  const later = shown.filter((i) => installmentPayment(i, month) === null)

  const row = (i: Installment) => {
    const n = installmentPayment(i, month)
    const end = addMonths(i.start, Math.max(1, i.months) - 1)
    const isOpen = open === i.id
    const cardLabel = cards.find((c) => c.id === i.cardRowId)?.label ?? 'No card'
    const fmt = i.currency === 'PHP' ? fmtPhp : fmtSgd
    return (
      <li key={i.id} className={cx(styles.instRow, n === null && styles.idle, isOpen && styles.open)}>
        <button className={styles.instHead} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i.id)}>
          <span className={styles.instMain}>
            <span className={cx(styles.instName, !i.item && styles.empty)}>{i.item || 'Untitled'}</span>
            <span className={styles.instSub}>
              {cardLabel} · {shortLabel(i.start)}–{shortLabel(end)}
            </span>
            <span className={styles.instProg}>
              {n !== null ? (
                <>
                  <span className="bar" aria-hidden>
                    <span className="bar-fill" style={{ width: `${(n / Math.max(1, i.months)) * 100}%` }} />
                  </span>
                  <span className={styles.instCount}>
                    {n} of {i.months}
                  </span>
                </>
              ) : (
                <span className={styles.instPill}>Not charged</span>
              )}
            </span>
          </span>
          <span className={styles.instAmount}>{fmt(i.monthly)}</span>
          <ChevronIcon className={styles.instChev} />
        </button>
        {isOpen && (
          <div className={styles.instBody}>
            <input
              className="name-input"
              value={i.item}
              placeholder="What did you buy?"
              onChange={(e) => edit(i.id, (x) => (x.item = e.target.value))}
            />
            <div className={styles.instGrid}>
              <label className="field">
                <span>Card</span>
                <select
                  value={cards.some((c) => c.id === i.cardRowId) ? i.cardRowId : ''}
                  onChange={(e) =>
                    edit(i.id, (x) => {
                      x.cardRowId = e.target.value
                      const r = cards.find((c) => c.id === e.target.value)
                      const g = r && groupOf(s, r.groupId)
                      if (g) x.currency = g.currency
                    })
                  }
                >
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                  <option value="">No card</option>
                </select>
              </label>
              <label className="field">
                <span>Monthly</span>
                <div className={styles.withSelect}>
                  <select value={i.currency} onChange={(e) => edit(i.id, (x) => (x.currency = e.target.value as Currency))}>
                    <option value="SGD">S$</option>
                    <option value="PHP">₱</option>
                  </select>
                  <NumInput value={i.monthly} onChange={(v) => edit(i.id, (x) => (x.monthly = v))} />
                </div>
              </label>
              <label className="field">
                <span>First payment</span>
                <input
                  type="month"
                  value={i.start}
                  onChange={(e) => e.target.value && edit(i.id, (x) => (x.start = e.target.value))}
                />
              </label>
              <label className="field">
                <span>Number of months</span>
                <NumInput value={i.months} onChange={(v) => edit(i.id, (x) => (x.months = Math.max(0, Math.round(v))))} />
              </label>
            </div>
            <button
              className={styles.instRemove}
              onClick={() => update((d) => void (d.installments = d.installments.filter((x) => x.id !== i.id)))}
            >
              <TrashIcon /> Remove
            </button>
          </div>
        )}
      </li>
    )
  }

  return (
    <main>
      <section className={cx(styles.summary, styles.two)}>
        <div className="card stat">
          <span className="stat-label">Due in {shortLabel(month)} (SGD)</span>
          <span className="stat-value">{fmtSgd(installmentTotal(s, month, 'SGD'))}</span>
        </div>
        <div className="card stat">
          <span className="stat-label">Due in {shortLabel(month)} (PHP)</span>
          <span className="stat-value">{fmtPhp(installmentTotal(s, month, 'PHP'))}</span>
        </div>
      </section>
      <p className={cx('muted small', styles.instHint)}>Each one adds to its card's bill in the months it's charged.</p>
      {options.length >= 3 && (
        <div className={cx('segmented', styles.instFilter)} role="radiogroup" aria-label="Card">
          {options.map((o) => (
            <button key={o.key} role="radio" aria-checked={filterKey === o.key} onClick={() => setCardFilter(o.key)}>
              {o.label} <span className="muted">{o.n}</span>
            </button>
          ))}
        </div>
      )}

      {active.length > 0 && (
        <div className="card">
          <ul className={styles.instList}>{active.map(row)}</ul>
        </div>
      )}
      {later.length > 0 && <h3 className={styles.subHead}>Not charged this month</h3>}
      {later.length > 0 && (
        <div className="card">
          <ul className={styles.instList}>{later.map(row)}</ul>
        </div>
      )}

      <button
        className="add-btn big"
        onClick={() => {
          const id = uid('i')
          update((d) => {
            const first = filterKey === 'all' ? cards[0] : cards.find((c) => c.id === filterKey)
            d.installments.push({
              id,
              item: '',
              cardRowId: first?.id ?? '',
              currency: (first && groupOf(s, first.groupId)?.currency) || ('SGD' as Currency),
              monthly: 0,
              start: month,
              months: 12,
            })
          })
          setOpen(id)
        }}
      >
        + Add installment
      </button>
    </main>
  )
}
