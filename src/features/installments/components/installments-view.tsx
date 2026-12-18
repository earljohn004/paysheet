import styles from '../installments.module.css'
import { cx } from '@/utils/cx'
import { useEffect, useState } from 'react'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { ChevronIcon, TrashIcon } from '@/components/icons'
import { NumInput } from '@/components/num-input'
import {
  addMonths,
  cardRows,
  groupOf,
  installmentPaidMonths,
  installmentPayment,
  installmentsOwed,
  installmentTotal,
  isBlankInstallment,
  keyLabel,
  shortLabel,
  uid,
} from '@/lib/state'
import { fmtPhp, fmtSgd } from '@/utils/format'
import type { Currency, Installment, MonthKey, TrackerState, Update } from '@/types/tracker'

export function InstallmentsView({
  s,
  month,
  update,
  cardFilter,
  onCardFilter,
}: {
  s: TrackerState
  month: MonthKey
  update: Update
  cardFilter: string
  onCardFilter: (key: string) => void
}) {
  const edit = (id: string, fn: (i: Installment) => void) =>
    update((d) => {
      const i = d.installments.find((x) => x.id === id)
      if (i) fn(i)
    })

  const cards = cardRows(s)
  const [open, setOpen] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Installment | null>(null)

  // Blank rows left behind by an abandoned "Add installment" are dropped.
  const dropBlanks = (keep: string | null) =>
    update((d) => void (d.installments = d.installments.filter((x) => x.id === keep || !isBlankInstallment(x))))
  const openRow = (id: string | null) => {
    const prev = s.installments.find((x) => x.id === open)
    if (prev && prev.id !== id && isBlankInstallment(prev)) dropBlanks(id)
    setOpen(id)
  }
  useEffect(() => {
    if (s.installments.some(isBlankInstallment)) dropBlanks(null)
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])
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
  const idle = shown.filter((i) => installmentPayment(i, month) === null)
  const later = idle.filter((i) => i.start > month)
  const finished = idle.filter((i) => i.start <= month)

  const row = (i: Installment) => {
    const n = installmentPayment(i, month)
    const end = addMonths(i.start, Math.max(1, i.months) - 1)
    const isOpen = open === i.id
    const cardLabel = cards.find((c) => c.id === i.cardRowId)?.label ?? 'No card'
    const fmt = i.currency === 'PHP' ? fmtPhp : fmtSgd
    return (
      <li key={i.id} className={cx(styles.instRow, n === null && styles.idle, isOpen && styles.open)}>
        <button className={styles.instHead} aria-expanded={isOpen} onClick={() => openRow(isOpen ? null : i.id)}>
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
            <label className="field">
              <span>Item</span>
              <input
                className="name-input"
                value={i.item}
                placeholder="What did you buy?"
                onChange={(e) => edit(i.id, (x) => (x.item = e.target.value))}
              />
            </label>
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
            <p className={styles.instTotal}>
              Last payment {keyLabel(end)} · total {fmt(i.monthly * i.months)}
            </p>
            <button className={styles.instRemove} onClick={() => setRemoving(i)}>
              <TrashIcon /> Remove…
            </button>
          </div>
        )}
      </li>
    )
  }

  const hide = s.hideTotals

  return (
    <main>
      <section className={styles.summary}>
        <div className="card stat">
          <span className="stat-label">Due in {shortLabel(month)} (SGD)</span>
          <span className="stat-value">{hide ? 'S$ ••••' : fmtSgd(installmentTotal(s, month, 'SGD'))}</span>
        </div>
        <div className="card stat">
          <span className="stat-label">Due in {shortLabel(month)} (PHP)</span>
          <span className="stat-value">{hide ? '₱ ••••' : fmtPhp(installmentTotal(s, month, 'PHP'))}</span>
        </div>
        <div className="card stat">
          <span className="stat-label">Still owed (SGD)</span>
          <span className="stat-value">{hide ? 'S$ ••••' : fmtSgd(installmentsOwed(s, month))}</span>
        </div>
      </section>
      <p className={cx('muted small', styles.instHint)}>
        Each one adds to its card's bill in the months it's charged.{' '}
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
      </p>
      {options.length >= 3 && (
        <div className={cx('segmented', styles.instFilter)} role="radiogroup" aria-label="Card">
          {options.map((o) => (
            <button key={o.key} role="radio" aria-checked={filterKey === o.key} onClick={() => onCardFilter(o.key)}>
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
      {later.length > 0 && <h3 className={styles.subHead}>Starts later</h3>}
      {later.length > 0 && (
        <div className="card">
          <ul className={styles.instList}>{later.map(row)}</ul>
        </div>
      )}
      {finished.length > 0 && (
        <details className={cx('card', styles.finished)}>
          <summary>
            Finished <span className="muted">{finished.length}</span>
          </summary>
          <ul className={styles.instList}>{finished.map(row)}</ul>
        </details>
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
          openRow(id)
        }}
      >
        + Add installment
      </button>

      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.item || 'this installment'}?`}
          body={removeBody(s, removing, cards)}
          confirm="Remove"
          onConfirm={() => {
            update((d) => void (d.installments = d.installments.filter((x) => x.id !== removing.id)))
            setRemoving(null)
          }}
          onCancel={() => setRemoving(null)}
        />
      )}
    </main>
  )
}

const joinList = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0])

function removeBody(s: TrackerState, i: Installment, cards: ReturnType<typeof cardRows>) {
  const bill = cards.find((c) => c.id === i.cardRowId)?.label ?? 'Other installments'
  const paid = installmentPaidMonths(s, i)
  if (paid.length === 0) return `It stops adding to ${bill}.`
  const fmt = i.currency === 'PHP' ? fmtPhp : fmtSgd
  return `${bill} drops by ${fmt(i.monthly)} in ${joinList(paid.map(shortLabel))}, already paid or closed.`
}
