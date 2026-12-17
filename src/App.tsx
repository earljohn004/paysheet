import { useEffect, useRef, useState } from 'react'
import { NumInput } from './NumInput'
import { SettingsView } from './Settings'
import {
  diff,
  emptySnapshot,
  fromSnapshot,
  isEmpty,
  isSignedIn,
  openRepository,
  signOut,
  toSnapshot,
  type PaysheetRepository,
} from './db'
import { SignIn } from './SignIn'
import { curSymbol, fmt, fmtPhp, fmtSgd } from './format'
import {
  MONTH_NAMES,
  addMonths,
  cardInstallments,
  cardRows,
  createMonth,
  currentKey,
  fromKey,
  groupOf,
  groupRowIds,
  hasMonth,
  initialState,
  installmentPayment,
  installmentTotal,
  isOpenMonth,
  isPaid,
  keyLabel,
  monthRate,
  monthSummary,
  rowAmount,
  setAmount,
  setPaid,
  shortLabel,
  syncOpenMonths,
  toKey,
  toSgd,
  uid,
  visibleGroups,
  visibleSections,
} from './state'
import type { Currency, Group, Installment, MonthKey, TrackerState } from './types'
import { isVirtual } from './types'

type View = 'month' | 'installments' | 'settings'
type Filter = 'all' | 'pending' | 'paid'
type RateStatus = 'loading' | 'live' | 'manual' | 'failed'
export type Update = (fn: (d: TrackerState) => void) => void

type SaveStatus = 'saved' | 'saving' | 'error'

const isAuthError = (e: unknown) => [401, 403].includes((e as { status?: number })?.status ?? 0)

export default function App() {
  const [signedIn, setSignedIn] = useState(isSignedIn)
  const [s, setS] = useState<TrackerState | null>(null)
  const [loadError, setLoadError] = useState('')
  const [view, setView] = useState<View>('month')
  const [month, setMonth] = useState<MonthKey>(currentKey)
  const [rateStatus, setRateStatus] = useState<RateStatus>('loading')
  const [ask, setAsk] = useState<MonthKey | null>(null)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const repo = useRef<PaysheetRepository | null>(null)
  const saved = useRef(emptySnapshot())
  const queue = useRef<Promise<void>>(Promise.resolve())

  const update: Update = (fn) =>
    setS((prev) => {
      if (!prev) return prev
      const draft = structuredClone(prev)
      fn(draft)
      syncOpenMonths(prev, draft)
      return draft
    })

  /* Load after sign-in */
  useEffect(() => {
    if (!signedIn) return
    let live = true
    openRepository()
      .then(async (r) => {
        const snap = await r.load()
        if (!live) return
        repo.current = r
        saved.current = snap
        const state = fromSnapshot(snap) ?? initialState()
        setS(state)
        if (!hasMonth(state, currentKey())) setAsk(currentKey())
      })
      .catch((e) => {
        if (!live) return
        if (isAuthError(e)) setSignedIn(false)
        else setLoadError(String(e?.message ?? e))
      })
    return () => {
      live = false
    }
  }, [signedIn])

  /* Save every change */
  useEffect(() => {
    const r = repo.current
    if (!s || !r) return
    const next = toSnapshot(s)
    const changes = diff(saved.current, next)
    if (isEmpty(changes)) return
    saved.current = next
    setSaveStatus('saving')
    queue.current = queue.current
      .then(() => r.apply(changes))
      .then(() => setSaveStatus('saved'))
      .catch((e) => {
        if (isAuthError(e)) return setSignedIn(false)
        console.error(e)
        setSaveStatus('error')
      })
  }, [s])

  const logOut = () => {
    signOut()
    repo.current = null
    saved.current = emptySnapshot()
    setS(null)
    setLoadError('')
    setSignedIn(false)
  }

  const goTo = (key: MonthKey) => {
    setMonth(key)
    if (s && !hasMonth(s, key)) setAsk(key)
  }

  const create = (key: MonthKey) => {
    update((d) => createMonth(d, key))
    setAsk(null)
  }

  /** Live rate: becomes the Settings rate, and the viewed month's rate when asked */
  const fetchRate = async (forMonth?: MonthKey) => {
    setRateStatus('loading')
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/SGD')
      const data = await res.json()
      const php = data?.rates?.PHP
      if (typeof php !== 'number') throw new Error('no rate')
      const rate = Math.round(php * 10000) / 10000
      update((d) => {
        d.rate = rate
        if (forMonth && d.months[forMonth]) d.months[forMonth].rate = rate
      })
      setRateStatus('live')
    } catch {
      setRateStatus('failed')
    }
  }

  const loaded = s !== null
  useEffect(() => {
    if (loaded) fetchRate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  if (!signedIn) return <SignIn onSignedIn={() => setSignedIn(true)} />

  if (!s) {
    return (
      <div className="app">
        <p className="loading">{loadError ? `Couldn't open your saved data: ${loadError}` : 'Opening Paysheet…'}</p>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="top">
        <div className="top-row">
          <h1>Paysheet</h1>
          <RateChip
            rate={view === 'settings' ? s.rate : monthRate(s, month)}
            status={rateStatus}
            onChange={(v) => {
              update((d) => {
                const m = view === 'settings' ? undefined : d.months[month]
                if (m) m.rate = v
                if (!m || isOpenMonth(month)) d.rate = v
              })
              setRateStatus('manual')
            }}
            onLive={() => fetchRate(view === 'settings' ? undefined : month)}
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
          <button role="tab" aria-selected={view === 'settings'} onClick={() => setView('settings')}>
            Settings
          </button>
        </nav>
      </header>

      {view !== 'settings' && <MonthNav month={month} known={Object.keys(s.months)} onChange={goTo} />}

      {view === 'month' &&
        (hasMonth(s, month) ? (
          <MonthView
            s={s}
            month={month}
            update={update}
            openInstallments={() => setView('installments')}
            openSettings={() => setView('settings')}
          />
        ) : (
          <main>
            <section className="card no-entry">
              <strong>No entry for {keyLabel(month)} yet</strong>
              <p className="muted small">
                Creating it copies your bills from Settings, with their "Same every month" amounts, your income and
                today's rate. Changes you make later in Settings won't touch it once the month is over.
              </p>
              <button className="primary-btn" onClick={() => create(month)}>
                Create {keyLabel(month)}
              </button>
            </section>
          </main>
        ))}
      {view === 'installments' && <InstallmentsView s={s} month={month} update={update} />}
      {view === 'settings' && <SettingsView s={s} update={update} />}

      <footer>
        {saveStatus === 'error'
          ? "Couldn't save the last change."
          : saveStatus === 'saving'
            ? 'Saving…'
            : 'Synced to your Paysheet server.'}{' '}
        <button className="link small" onClick={logOut}>
          Sign out
        </button>
      </footer>

      {ask && (
        <ConfirmDialog
          title={`Create a ${keyLabel(ask)} entry?`}
          body={`${keyLabel(ask)} will get its own copy of your bills and amounts from Settings. Changing a bill later won't change months that are already over.`}
          confirm="Create"
          onConfirm={() => create(ask)}
          onCancel={() => setAsk(null)}
        />
      )}
    </div>
  )
}

function ConfirmDialog(props: {
  title: string
  body: string
  confirm: string
  onConfirm: () => void
  onCancel: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const ok = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    ok.current?.focus()
  }, [])
  return (
    <dialog
      ref={ref}
      className="confirm"
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault()
        props.onCancel()
      }}
    >
      <h2 id="confirm-title">{props.title}</h2>
      <p className="muted">{props.body}</p>
      <div className="confirm-actions">
        <button className="ghost-btn" onClick={props.onCancel}>
          Not now
        </button>
        <button className="primary-btn" ref={ok} onClick={props.onConfirm}>
          {props.confirm}
        </button>
      </div>
    </dialog>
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

function MonthView(props: {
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
      <section className="card hero">
        <div className={`hero-net ${sum.net < 0 ? 'neg' : ''}`}>
          <span className="stat-label">Net</span>
          <span className="hero-value">{fmtSgd(sum.net)}</span>
          <span className="stat-sub">{(sum.pct * 100).toFixed(2)}% of income</span>
        </div>
        <div className="hero-side">
          <div className="hero-fig income">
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
          <div className="hero-fig expenses">
            <span className="stat-label">Expenses</span>
            <span className="stat-value">{fmtSgd(sum.expenses)}</span>
            {m.adjustment !== 0 && <span className="stat-sub">incl. adjustment {fmtSgd(m.adjustment)}</span>}
          </div>
        </div>
        <div className="hero-progress">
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

      <div className="row-between filter-row">
        <div className="segmented" role="radiogroup" aria-label="Show">
          {(['all', 'pending', 'paid'] as Filter[]).map((f) => (
            <button key={f} role="radio" aria-checked={filter === f} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : f === 'pending' ? 'To pay' : 'Paid'}
            </button>
          ))}
        </div>
        <button className="link small" onClick={props.openSettings}>
          Edit groups
        </button>
      </div>

      {visibleSections(s, month).map((sec) => {
        const groups = shownGroups.filter((g) => g.sectionId === sec.id)
        const total = groups.reduce((a, g) => a + (sum.t[g.id]?.sgd ?? 0), 0)
        return (
          <section key={sec.id} className="group">
            <div className="group-head">
              <h2>{sec.name}</h2>
              <span className="group-total">{fmtSgd(total)}</span>
            </div>
            {groups.length === 0 && <p className="muted small">No groups yet. Add one in Settings.</p>}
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

      <section className="card adjust">
        <div>
          <strong>Adjustments</strong>
          <p className="muted small">Added to this month's expenses. Use a minus sign to take away.</p>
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

function GroupCard(props: {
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
    <div className="card section">
      <div className="section-head">
        <div>
          <span className="section-name">{group.name}</span>
          <span className="cur-tag">{cur}</span>
        </div>
        <span className="section-total">
          {fmt(total, cur)}
          {cur === 'PHP' && <small> · {fmtSgd(toSgd(total, 'PHP', monthRate(s, month)))}</small>}
        </span>
      </div>

      {ids.length === 0 && <p className="empty">No bills in this group yet.</p>}
      {ids.length > 0 && visible.length === 0 && (
        <p className="empty">{filter === 'paid' ? 'Nothing paid here yet.' : 'All paid here.'}</p>
      )}

      <ul className="bills">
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
            <li key={id} className={`bill ${paid ? 'paid' : ''}`}>
              <button className="bill-toggle" role="checkbox" aria-checked={paid} onClick={() => togglePaid(id)}>
                <span className="check" aria-hidden>
                  <svg viewBox="0 0 24 24">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
                <span className="bill-text">
                  <span className="bill-name">{virtual ? 'Other installments' : row?.label}</span>
                  <span className="bill-sub">{sub}</span>
                </span>
              </button>
              {isCard ? (
                <button className="amount ro link-amt" onClick={props.openInstallments} title="Open Installments">
                  {fmt(amt, cur)}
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
        <button
          className="link small mark-all"
          onClick={() =>
            update((d) => {
              for (const id of ids) if (rowAmount(s, month, id) !== 0) setPaid(d, month, id, true)
            })
          }
        >
          Mark all paid
        </button>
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

  const cards = cardRows(s)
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
        Each installment adds to its card's bill on the Bills page for the months it's charged. Pick which
        bills are cards in Settings.
      </p>
      {options.length >= 3 && (
        <div className="segmented inst-filter" role="radiogroup" aria-label="Card">
          {options.map((o) => (
            <button key={o.key} role="radio" aria-checked={filterKey === o.key} onClick={() => setCardFilter(o.key)}>
              {o.label} <span className="muted">{o.n}</span>
            </button>
          ))}
        </div>
      )}

      {active.map(card)}
      {later.length > 0 && <h3 className="sub-head">Not charged this month</h3>}
      {later.map(card)}

      <button
        className="add-btn big"
        onClick={() =>
          update((d) => {
            const first = filterKey === 'all' ? cards[0] : cards.find((c) => c.id === filterKey)
            d.installments.push({
              id: uid('i'),
              item: '',
              cardRowId: first?.id ?? '',
              currency: (first && groupOf(s, first.groupId)?.currency) || ('SGD' as Currency),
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
