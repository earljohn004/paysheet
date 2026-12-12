import { useEffect, useRef, useState } from 'react'
import { NumInput } from './NumInput'
import {
  MONTH_NAMES,
  addMonths,
  currentKey,
  ensureMonth,
  fromKey,
  initialState,
  installmentPayment,
  installmentTotal,
  keyLabel,
  monthSummary,
  rowAmount,
  sectionRowIds,
  shortLabel,
  toKey,
  toSgd,
  uid,
} from './state'
import type { Currency, Installment, MonthKey, SectionId, TrackerState } from './types'
import { INSTALLMENT_ROW, SECTION_CURRENCY } from './types'

const sign = (n: number) => (n < 0 ? '-' : '')
const fmtSgd = (n: number) => sign(n) + 'S$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtPhp = (n: number) => sign(Math.round(n)) + '₱' + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 })
const fmt = (n: number, c: Currency) => (c === 'SGD' ? fmtSgd(n) : fmtPhp(n))

type View = 'month' | 'installments'
type Filter = 'all' | 'pending' | 'paid'
type RateStatus = 'loading' | 'live' | 'manual' | 'failed'
type Update = (fn: (d: TrackerState) => void) => void

export default function App() {
  const [s, setS] = useState<TrackerState>(initialState)
  const [view, setView] = useState<View>('month')
  const [month, setMonth] = useState<MonthKey>(currentKey)
  const [rateStatus, setRateStatus] = useState<RateStatus>('loading')

  const update: Update = (fn) =>
    setS((prev) => {
      const draft = structuredClone(prev)
      fn(draft)
      return draft
    })

  const goTo = (key: MonthKey) => {
    update((d) => ensureMonth(d, key))
    setMonth(key)
  }

  const fetchRate = async () => {
    setRateStatus('loading')
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/SGD')
      const data = await res.json()
      const php = data?.rates?.PHP
      if (typeof php !== 'number') throw new Error('no rate')
      update((d) => {
        d.rate = Math.round(php * 10000) / 10000
      })
      setRateStatus('live')
    } catch {
      setRateStatus('failed')
    }
  }

  useEffect(() => {
    fetchRate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="app">
      <header className="top">
        <div className="top-row">
          <h1>Paysheet</h1>
          <RateChip
            rate={s.rate}
            status={rateStatus}
            onChange={(v) => {
              update((d) => {
                d.rate = v
              })
              setRateStatus('manual')
            }}
            onLive={fetchRate}
          />
        </div>
        <nav className="tabs" role="tablist">
          <button role="tab" aria-selected={view === 'month'} onClick={() => setView('month')}>
            Bills
          </button>
          <button role="tab" aria-selected={view === 'installments'} onClick={() => setView('installments')}>
            Installments
            {s.installments.length > 0 && <span className="badge">{s.installments.length}</span>}
          </button>
        </nav>
      </header>

      <MonthNav month={month} known={Object.keys(s.months)} onChange={goTo} />

      {view === 'month' ? (
        <MonthView s={s} month={month} update={update} openInstallments={() => setView('installments')} />
      ) : (
        <InstallmentsView s={s} month={month} update={update} />
      )}

      <footer>Nothing is saved. A refresh starts over.</footer>
    </div>
  )
}


/* ---------------- Rate ---------------- */

function RateChip(props: { rate: number; status: RateStatus; onChange: (v: number) => void; onLive: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false))
  const note = {
    loading: 'Getting live rate…',
    live: 'Live rate',
    manual: 'Your rate',
    failed: 'Live rate unavailable',
  }[props.status]
  return (
    <div className="rate" ref={ref}>
      <button className="chip" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className={`dot-status ${props.status}`} />
        S$1 = ₱{props.rate.toLocaleString('en-US', { maximumFractionDigits: 4 })}
      </button>
      {open && (
        <div className="popover rate-pop">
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

/* ---------------- Month navigation and picker ---------------- */

function MonthNav({ month, known, onChange }: { month: MonthKey; known: string[]; onChange: (k: MonthKey) => void }) {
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

/* ---------------- Month view ---------------- */

const GROUPS: { title: string; sections: { id: SectionId; name: string }[] }[] = [
  {
    title: 'Fixed',
    sections: [
      { id: 'fixed-sg', name: 'Singapore' },
      { id: 'fixed-ph', name: 'Philippines' },
    ],
  },
  {
    title: 'Other spending',
    sections: [
      { id: 'other-sg', name: 'Singapore' },
      { id: 'other-ph', name: 'Philippines' },
    ],
  },
]

function MonthView(props: { s: TrackerState; month: MonthKey; update: Update; openInstallments: () => void }) {
  const { s, month, update } = props
  const [filter, setFilter] = useState<Filter>('all')
  const m = s.months[month]
  const sum = monthSummary(s, month)
  if (!m) return null
  const pctPaid = sum.bills > 0 ? Math.min(100, (sum.paid / sum.bills) * 100) : 0

  const setMeta = (field: 'income' | 'adjustment', v: number) =>
    update((d) => {
      d.months[month][field] = v
    })

  return (
    <main>
      <section className="summary">
        <div className="card stat income">
          <span className="stat-label">Income</span>
          <div className="stat-input">
            <span>S$</span>
            <NumInput value={m.income} onChange={(v) => setMeta('income', v)} ariaLabel="Income in SGD" />
          </div>
        </div>
        <div className="card stat expenses">
          <span className="stat-label">Expenses</span>
          <span className="stat-value">{fmtSgd(sum.expenses)}</span>
          {m.adjustment !== 0 && <span className="stat-sub">incl. adjustment {fmtSgd(m.adjustment)}</span>}
        </div>
        <div className={`card stat net ${sum.net < 0 ? 'neg' : ''}`}>
          <span className="stat-label">Net</span>
          <span className="stat-value">{fmtSgd(sum.net)}</span>
          <span className="stat-sub">{(sum.pct * 100).toFixed(2)}% of income</span>
        </div>
      </section>

      <section className="card progress">
        <div className="row-between">
          <strong>
            {sum.paidCount} of {sum.count} bills paid
          </strong>
          <span className="muted">
            {fmtSgd(sum.bills - sum.paid)} left to pay
          </span>
        </div>
        <div className="bar" aria-hidden>
          <div className="bar-fill" style={{ width: `${pctPaid}%` }} />
        </div>
      </section>

      {m.copiedFrom && (
        <div className="notice">
          <span>
            Amounts copied from {keyLabel(m.copiedFrom)}. Everything starts as to pay.
          </span>
          <button
            className="link"
            onClick={() =>
              update((d) => {
                d.months[month].amounts = {}
                d.months[month].copiedFrom = undefined
              })
            }
          >
            Start empty
          </button>
          <button
            className="link"
            onClick={() =>
              update((d) => {
                d.months[month].copiedFrom = undefined
              })
            }
          >
            Keep
          </button>
        </div>
      )}

      <div className="segmented" role="radiogroup" aria-label="Show">
        {(['all', 'pending', 'paid'] as Filter[]).map((f) => (
          <button key={f} role="radio" aria-checked={filter === f} onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f === 'pending' ? 'To pay' : 'Paid'}
          </button>
        ))}
      </div>

      {GROUPS.map((g) => {
        const groupTotal = g.sections.reduce((a, sec) => a + sum.t[sec.id].sgd, 0)
        return (
          <section key={g.title} className="group">
            <div className="group-head">
              <h2>{g.title}</h2>
              <span className="group-total">{fmtSgd(groupTotal)}</span>
            </div>
            {g.sections.map((sec) => (
              <SectionCard
                key={sec.id}
                s={s}
                month={month}
                section={sec.id}
                name={sec.name}
                filter={filter}
                update={update}
                openInstallments={props.openInstallments}
              />
            ))}
          </section>
        )
      })}

      <section className="card adjust">
        <div>
          <strong>Adjustments</strong>
          <p className="muted small">Added to this month's expenses. Use a minus sign to take away.</p>
        </div>
        <div className="stat-input">
          <span>S$</span>
          <NumInput value={m.adjustment} onChange={(v) => setMeta('adjustment', v)} ariaLabel="Adjustment in SGD" />
        </div>
      </section>
    </main>
  )
}

function SectionCard(props: {
  s: TrackerState
  month: MonthKey
  section: SectionId
  name: string
  filter: Filter
  update: Update
  openInstallments: () => void
}) {
  const { s, month, section, update, filter } = props
  const [editing, setEditing] = useState(false)
  const cur = SECTION_CURRENCY[section]
  const m = s.months[month]
  const ids = sectionRowIds(s, month, section)
  const total = ids.reduce((a, id) => a + rowAmount(s, month, id), 0)
  const visible = editing
    ? ids
    : ids.filter((id) => {
        const paid = !!m.paid[id]
        if (filter === 'paid') return paid
        if (filter === 'pending') return !paid && rowAmount(s, month, id) !== 0
        return true
      })

  const togglePaid = (id: string) =>
    update((d) => {
      d.months[month].paid[id] = !d.months[month].paid[id]
    })

  const allPaid = ids.length > 0 && ids.every((id) => m.paid[id] || rowAmount(s, month, id) === 0)

  return (
    <div className="card section">
      <div className="section-head">
        <div>
          <span className="section-name">{props.name}</span>
          <span className="cur-tag">{cur}</span>
        </div>
        <div className="section-actions">
          <span className="section-total">
            {fmt(total, cur)}
            {cur === 'PHP' && <small> · {fmtSgd(toSgd(total, 'PHP', s.rate))}</small>}
          </span>
          <button
            className={`icon-btn ${editing ? 'on' : ''}`}
            aria-label={editing ? 'Done editing' : 'Edit items'}
            title={editing ? 'Done' : 'Edit items'}
            onClick={() => setEditing((e) => !e)}
          >
            {editing ? 'Done' : '✎'}
          </button>
        </div>
      </div>

      {visible.length === 0 && (
        <p className="empty">{filter === 'paid' ? 'Nothing paid here yet.' : 'All paid here.'}</p>
      )}

      <ul className="bills">
        {visible.map((id) => {
          const isInst = id === INSTALLMENT_ROW.SGD || id === INSTALLMENT_ROW.PHP
          const row = s.rows.find((r) => r.id === id)
          const amt = rowAmount(s, month, id)
          const paid = !!m.paid[id]
          return (
            <li key={id} className={`bill ${paid ? 'paid' : ''} ${editing ? 'editing' : ''}`}>
              {editing && !isInst ? (
                <>
                  <input
                    className="name-input"
                    value={row?.label ?? ''}
                    aria-label="Item name"
                    onChange={(e) =>
                      update((d) => {
                        const r = d.rows.find((x) => x.id === id)
                        if (r) r.label = e.target.value
                      })
                    }
                  />
                  <button
                    className="icon-btn danger"
                    aria-label={`Remove ${row?.label}`}
                    onClick={() =>
                      update((d) => {
                        d.rows = d.rows.filter((x) => x.id !== id)
                      })
                    }
                  >
                    🗑
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="bill-toggle"
                    role="checkbox"
                    aria-checked={paid}
                    onClick={() => togglePaid(id)}
                  >
                    <span className="check" aria-hidden>
                      {paid ? '✓' : ''}
                    </span>
                    <span className="bill-text">
                      <span className="bill-name">{isInst ? 'CC installments' : row?.label}</span>
                      <span className="bill-sub">
                        {paid ? 'Paid' : amt ? 'To pay' : 'No amount yet'}
                        {cur === 'PHP' && amt !== 0 && ` · ${fmtSgd(toSgd(amt, 'PHP', s.rate))}`}
                      </span>
                    </span>
                  </button>
                  {isInst ? (
                    <button className="amount ro link-amt" onClick={props.openInstallments} title="Open Installments">
                      {fmt(amt, cur)}
                    </button>
                  ) : (
                    <label className="amount">
                      <span className="cur">{cur === 'SGD' ? 'S$' : '₱'}</span>
                      <NumInput
                        value={amt}
                        ariaLabel={`${row?.label} amount`}
                        onChange={(v) =>
                          update((d) => {
                            d.months[month].amounts[id] = v
                          })
                        }
                      />
                    </label>
                  )}
                </>
              )}
            </li>
          )
        })}
      </ul>

      {editing ? (
        <button
          className="add-btn"
          onClick={() =>
            update((d) => {
              d.rows.push({ id: uid('r'), label: 'New item', section })
            })
          }
        >
          + Add item
        </button>
      ) : (
        ids.length > 0 &&
        !allPaid && (
          <button
            className="link small mark-all"
            onClick={() =>
              update((d) => {
                for (const id of ids) if (rowAmount(s, month, id) !== 0) d.months[month].paid[id] = true
              })
            }
          >
            Mark all paid
          </button>
        )
      )}
    </div>
  )
}

/* ---------------- Installments ---------------- */

function InstallmentsView({ s, month, update }: { s: TrackerState; month: MonthKey; update: Update }) {
  const edit = (id: string, fn: (i: Installment) => void) =>
    update((d) => {
      const i = d.installments.find((x) => x.id === id)
      if (i) fn(i)
    })

  const active = s.installments.filter((i) => installmentPayment(i, month) !== null)
  const later = s.installments.filter((i) => installmentPayment(i, month) === null)

  const card = (i: Installment) => {
    const n = installmentPayment(i, month)
    const end = addMonths(i.start, Math.max(1, i.months) - 1)
    return (
      <div key={i.id} className={`card inst ${n === null ? 'inactive' : ''}`}>
        <div className="inst-top">
          <input
            className="name-input big"
            value={i.item}
            placeholder="What did you buy?"
            onChange={(e) => edit(i.id, (x) => (x.item = e.target.value))}
          />
          <button
            className="icon-btn danger"
            aria-label="Remove installment"
            onClick={() => update((d) => void (d.installments = d.installments.filter((x) => x.id !== i.id)))}
          >
            🗑
          </button>
        </div>
        <div className="inst-grid">
          <label className="field">
            <span>Card</span>
            <input value={i.card} placeholder="e.g. CC: DBS SG" onChange={(e) => edit(i.id, (x) => (x.card = e.target.value))} />
          </label>
          <label className="field">
            <span>Monthly</span>
            <div className="with-select">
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
        <div className="inst-foot">
          {n !== null ? (
            <>
              <span className="pill on">
                Payment {n} of {i.months} in {shortLabel(month)}
              </span>
              <div className="bar small" aria-hidden>
                <div className="bar-fill" style={{ width: `${(n / Math.max(1, i.months)) * 100}%` }} />
              </div>
            </>
          ) : (
            <span className="pill">Not charged in {shortLabel(month)}</span>
          )}
          <span className="muted small">
            {shortLabel(i.start)} to {shortLabel(end)}
          </span>
        </div>
      </div>
    )
  }

  return (
    <main>
      <section className="summary two">
        <div className="card stat">
          <span className="stat-label">Due in {shortLabel(month)} (SGD)</span>
          <span className="stat-value">{fmtSgd(installmentTotal(s, month, 'SGD'))}</span>
        </div>
        <div className="card stat">
          <span className="stat-label">Due in {shortLabel(month)} (PHP)</span>
          <span className="stat-value">{fmtPhp(installmentTotal(s, month, 'PHP'))}</span>
        </div>
      </section>
      <p className="muted small hint">
        These totals show up as a "CC installments" line under Fixed bills for each month they're charged.
      </p>

      {active.map(card)}
      {later.length > 0 && <h3 className="sub-head">Not charged this month</h3>}
      {later.map(card)}

      <button
        className="add-btn big"
        onClick={() =>
          update((d) => {
            d.installments.push({
              id: uid('i'),
              item: '',
              card: '',
              currency: 'SGD',
              monthly: 0,
              start: month,
              months: 12,
            })
          })
        }
      >
        + Add installment
      </button>
    </main>
  )
}

/* ---------------- helpers ---------------- */

function useClickOutside<T extends HTMLElement>(onOutside: () => void) {
  const ref = useRef<T>(null)
  const cb = useRef(onOutside)
  cb.current = onOutside
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) cb.current()
    }
    const k = (e: KeyboardEvent) => e.key === 'Escape' && cb.current()
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', k)
    return () => {
      document.removeEventListener('mousedown', h)
      document.removeEventListener('keydown', k)
    }
  }, [])
  return ref
}
