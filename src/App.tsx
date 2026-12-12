import { Fragment, useEffect, useState } from 'react'
import { NumInput } from './NumInput'
import {
  initialState,
  installmentActive,
  installmentTotal,
  monthLabel,
  monthSummary,
  nextMonth,
  rowAmount,
  sectionRowIds,
  sectionTotal,
  toSgd,
  uid,
} from './state'
import type { Currency, Installment, SectionId, TrackerState } from './types'
import { INSTALLMENT_ROW, SECTION_CURRENCY } from './types'

const fmtSgd = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const fmtPhp = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 })
const fmt = (n: number, c: Currency) => (c === 'SGD' ? fmtSgd(n) : fmtPhp(n))

type Tab = 'tracker' | 'installments'
type RateStatus = { kind: 'loading' } | { kind: 'live'; at: string } | { kind: 'manual' } | { kind: 'failed' }

export default function App() {
  const [s, setS] = useState<TrackerState>(initialState)
  const [tab, setTab] = useState<Tab>('tracker')
  const [rateStatus, setRateStatus] = useState<RateStatus>({ kind: 'loading' })

  const update = (fn: (draft: TrackerState) => void) =>
    setS((prev) => {
      const draft = structuredClone(prev)
      fn(draft)
      return draft
    })

  const fetchRate = async () => {
    setRateStatus({ kind: 'loading' })
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/SGD')
      const data = await res.json()
      const php = data?.rates?.PHP
      if (typeof php !== 'number') throw new Error('no rate')
      update((d) => {
        d.rate = Math.round(php * 10000) / 10000
      })
      setRateStatus({ kind: 'live', at: new Date().toLocaleString() })
    } catch {
      setRateStatus({ kind: 'failed' })
    }
  }

  useEffect(() => {
    fetchRate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const addMonth = () =>
    update((d) => {
      const last = d.months[d.months.length - 1]
      const m = nextMonth(last)
      d.months.push(m)
      d.amounts[m.id] = { ...(d.amounts[last.id] ?? {}) }
      d.paid[m.id] = {}
      d.meta[m.id] = { income: d.meta[last.id]?.income ?? 0, adjustment: 0 }
    })

  const removeMonth = (id: string) => {
    if (s.months.length <= 1) return
    if (!confirm('Remove this month and its amounts?')) return
    update((d) => {
      d.months = d.months.filter((m) => m.id !== id)
      delete d.amounts[id]
      delete d.paid[id]
      delete d.meta[id]
      for (const i of d.installments) {
        if (i.startMonthId === id) i.startMonthId = d.months[0].id
      }
    })
  }

  return (
    <div className="app">
      <header className="topbar">
        <h1>Finance Tracker</h1>
        <div className="rate">
          <label>
            1 SGD =
            <NumInput
              value={s.rate}
              ariaLabel="PHP per SGD"
              onChange={(v) => {
                update((d) => {
                  d.rate = v
                })
                setRateStatus({ kind: 'manual' })
              }}
            />
            PHP
          </label>
          <button className="ghost" onClick={fetchRate}>
            Use live rate
          </button>
          <span className="muted small">
            {rateStatus.kind === 'loading' && 'Getting live rate…'}
            {rateStatus.kind === 'live' && `Live rate, ${rateStatus.at}`}
            {rateStatus.kind === 'manual' && 'Manual rate'}
            {rateStatus.kind === 'failed' && 'Live rate unavailable, using manual rate'}
          </span>
        </div>
        <nav className="tabs">
          <button className={tab === 'tracker' ? 'active' : ''} onClick={() => setTab('tracker')}>
            Tracker
          </button>
          <button className={tab === 'installments' ? 'active' : ''} onClick={() => setTab('installments')}>
            CC Installments
          </button>
        </nav>
      </header>

      {tab === 'tracker' ? (
        <Tracker s={s} update={update} addMonth={addMonth} removeMonth={removeMonth} />
      ) : (
        <Installments s={s} update={update} />
      )}

      <footer className="muted small">
        Click the dot on a row to mark it paid (dark grey). White means pending. Nothing is saved: a refresh starts
        over.
      </footer>
    </div>
  )
}

interface TrackerProps {
  s: TrackerState
  update: (fn: (d: TrackerState) => void) => void
  addMonth: () => void
  removeMonth: (id: string) => void
}

function Tracker({ s, update, addMonth, removeMonth }: TrackerProps) {
  const summaries = Object.fromEntries(s.months.map((m) => [m.id, monthSummary(s, m.id)]))

  const togglePaid = (monthId: string, rowId: string) =>
    update((d) => {
      d.paid[monthId] ??= {}
      d.paid[monthId][rowId] = !d.paid[monthId][rowId]
    })

  const setAmount = (monthId: string, rowId: string, v: number) =>
    update((d) => {
      d.amounts[monthId] ??= {}
      d.amounts[monthId][rowId] = v
    })

  const addRow = (section: SectionId) =>
    update((d) => {
      d.rows.push({ id: uid('r'), label: 'New item', section })
    })

  const SubHeader = ({ title, band }: { title: string; band: string }) => (
    <tr>
      <td className={`band ${band}`} />
      <td className="label sub">{title}</td>
      {s.months.map((m) => (
        <Fragment key={m.id}>
          <td className="colhead">PHP</td>
          <td className="colhead">SGD</td>
        </Fragment>
      ))}
    </tr>
  )

  const SectionRows = ({ section, band }: { section: SectionId; band: string }) => {
    const cur = SECTION_CURRENCY[section]
    return (
      <>
        {sectionRowIds(s, section).map((rowId) => {
          const isInst = rowId === INSTALLMENT_ROW.SGD || rowId === INSTALLMENT_ROW.PHP
          const row = s.rows.find((r) => r.id === rowId)
          return (
            <tr key={rowId}>
              <td className={`band ${band}`} />
              <td className="label item">
                {isInst ? (
                  <span className="inst-label" title="Summed from the CC Installments tab">
                    CC Installments ({cur})
                  </span>
                ) : (
                  <div className="label-edit">
                    <input
                      value={row?.label ?? ''}
                      aria-label="Item name"
                      onChange={(e) =>
                        update((d) => {
                          const r = d.rows.find((x) => x.id === rowId)
                          if (r) r.label = e.target.value
                        })
                      }
                    />
                    <button
                      className="icon danger"
                      title="Remove row"
                      onClick={() =>
                        update((d) => {
                          d.rows = d.rows.filter((x) => x.id !== rowId)
                        })
                      }
                    >
                      ×
                    </button>
                  </div>
                )}
              </td>
              {s.months.map((m) => {
                const paid = !!s.paid[m.id]?.[rowId]
                const amt = rowAmount(s, m.id, rowId)
                const cls = paid ? 'cell paid' : 'cell'
                const toggle = (
                  <button
                    className={`dot ${paid ? 'on' : ''}`}
                    title={paid ? 'Paid. Click to mark pending' : 'Pending. Click to mark paid'}
                    aria-label={paid ? 'Mark pending' : 'Mark paid'}
                    onClick={() => togglePaid(m.id, rowId)}
                  />
                )
                if (cur === 'SGD') {
                  return (
                    <Fragment key={m.id}>
                      <td className={`cell na ${paid ? 'paid' : ''}`}>{toggle}</td>
                      <td className={cls}>
                        {isInst ? (
                          <span className="num ro">{fmtSgd(amt)}</span>
                        ) : (
                          <NumInput value={amt} onChange={(v) => setAmount(m.id, rowId, v)} />
                        )}
                      </td>
                    </Fragment>
                  )
                }
                return (
                  <Fragment key={m.id}>
                    <td className={cls}>
                      <div className="cell-inner">
                        {toggle}
                        {isInst ? (
                          <span className="num ro">{fmtPhp(amt)}</span>
                        ) : (
                          <NumInput value={amt} onChange={(v) => setAmount(m.id, rowId, v)} />
                        )}
                      </div>
                    </td>
                    <td className={`${cls} computed`}>{fmtSgd(toSgd(amt, 'PHP', s.rate))}</td>
                  </Fragment>
                )
              })}
            </tr>
          )
        })}
        <tr className="addrow">
          <td className={`band ${band}`} />
          <td className="label">
            <button className="ghost small" onClick={() => addRow(section)}>
              + Add row
            </button>
          </td>
          <td colSpan={s.months.length * 2} />
        </tr>
      </>
    )
  }

  const SgTotal = ({ section, band }: { section: SectionId; band: string }) => (
    <tr>
      <td className={`band ${band}`} />
      <td className="label total-sg">SGD Total</td>
      {s.months.map((m) => (
        <td key={m.id} colSpan={2} className="cell total-sg-val">
          {fmtSgd(sectionTotal(s, m.id, section).sgd)}
        </td>
      ))}
    </tr>
  )

  const PhTotal = ({ section, band }: { section: SectionId; band: string }) => (
    <tr>
      <td className={`band ${band}`} />
      <td className="label total">Total</td>
      {s.months.map((m) => {
        const t = sectionTotal(s, m.id, section)
        return (
          <Fragment key={m.id}>
            <td className="cell total-val">{fmtPhp(t.php)}</td>
            <td className="cell total-val">{fmtSgd(t.sgd)}</td>
          </Fragment>
        )
      })}
    </tr>
  )

  const Spacer = () => (
    <tr className="spacer">
      <td colSpan={2 + s.months.length * 2} />
    </tr>
  )

  return (
    <div className="sheet-wrap">
      <table className="sheet">
        <colgroup>
          <col className="c-band" />
          <col className="c-label" />
          {s.months.map((m) => (
            <Fragment key={m.id}>
              <col className="c-val" />
              <col className="c-val" />
            </Fragment>
          ))}
        </colgroup>
        <thead>
          <tr>
            <th />
            <th className="label bank">
              <span>Bank</span>
              <button className="primary small" onClick={addMonth}>
                + Add month
              </button>
            </th>
            {s.months.map((m) => (
              <th key={m.id} colSpan={2} className="month">
                <span>{monthLabel(m)}</span>
                {s.months.length > 1 && (
                  <button className="icon" title="Remove month" onClick={() => removeMonth(m.id)}>
                    ×
                  </button>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td />
            <td className="label sum income">INCOME (SGD)</td>
            {s.months.map((m) => (
              <td key={m.id} colSpan={2} className="cell sum-income">
                <NumInput
                  value={s.meta[m.id]?.income ?? 0}
                  ariaLabel="Income"
                  onChange={(v) =>
                    update((d) => {
                      d.meta[m.id] ??= { income: 0, adjustment: 0 }
                      d.meta[m.id].income = v
                    })
                  }
                />
              </td>
            ))}
          </tr>
          <tr>
            <td />
            <td className="label sum expenses">EXPENSES</td>
            {s.months.map((m) => (
              <td key={m.id} colSpan={2} className="cell sum-expenses">
                {fmtSgd(summaries[m.id].expenses)}
              </td>
            ))}
          </tr>
          <tr>
            <td />
            <td className="label sum net">NET</td>
            {s.months.map((m) => (
              <td key={m.id} colSpan={2} className={`cell sum-net ${summaries[m.id].net < 0 ? 'neg' : ''}`}>
                {fmtSgd(summaries[m.id].net)}
              </td>
            ))}
          </tr>
          <tr>
            <td />
            <td className="label sum pct">Net Percentage</td>
            {s.months.map((m) => (
              <td key={m.id} colSpan={2} className="cell sum-pct">
                {(summaries[m.id].pct * 100).toFixed(2)}%
              </td>
            ))}
          </tr>
          <tr>
            <td />
            <td className="label sum pending">Still to pay</td>
            {s.months.map((m) => (
              <td key={m.id} colSpan={2} className="cell sum-pending">
                {fmtSgd(summaries[m.id].pending)}
              </td>
            ))}
          </tr>

          {Spacer()}

          <tr>
            <td className="band fixed" />
            <td className="label group fixed">FIXED TOTAL</td>
            {s.months.map((m) => (
              <td key={m.id} colSpan={2} className="cell group-val fixed">
                {fmtSgd(summaries[m.id].fixed)}
              </td>
            ))}
          </tr>
          {SubHeader({ title: 'SINGAPORE', band: 'fixed' })}
          {SectionRows({ section: 'fixed-sg', band: 'fixed' })}
          {SgTotal({ section: 'fixed-sg', band: 'fixed' })}
          {SubHeader({ title: 'PHILIPPINES', band: 'fixed' })}
          {SectionRows({ section: 'fixed-ph', band: 'fixed' })}
          {PhTotal({ section: 'fixed-ph', band: 'fixed' })}

          {Spacer()}

          <tr>
            <td className="band other" />
            <td className="label group other">OTHER SPENDING TOTAL</td>
            {s.months.map((m) => (
              <td key={m.id} colSpan={2} className="cell group-val other">
                {fmtSgd(summaries[m.id].other)}
              </td>
            ))}
          </tr>
          {SubHeader({ title: 'SINGAPORE', band: 'other' })}
          {SectionRows({ section: 'other-sg', band: 'other' })}
          {SgTotal({ section: 'other-sg', band: 'other' })}
          {SubHeader({ title: 'PHILIPPINES', band: 'other' })}
          {SectionRows({ section: 'other-ph', band: 'other' })}
          {PhTotal({ section: 'other-ph', band: 'other' })}

          {Spacer()}

          <tr>
            <td />
            <td className="label adjust" title="Added to expenses. Use a negative number to reduce them.">
              ADJUSTMENTS (SGD)
            </td>
            {s.months.map((m) => (
              <td key={m.id} colSpan={2} className="cell adjust-val">
                <NumInput
                  value={s.meta[m.id]?.adjustment ?? 0}
                  ariaLabel="Adjustment"
                  onChange={(v) =>
                    update((d) => {
                      d.meta[m.id] ??= { income: 0, adjustment: 0 }
                      d.meta[m.id].adjustment = v
                    })
                  }
                />
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function Installments({ s, update }: { s: TrackerState; update: (fn: (d: TrackerState) => void) => void }) {
  const edit = (id: string, fn: (i: Installment) => void) =>
    update((d) => {
      const i = d.installments.find((x) => x.id === id)
      if (i) fn(i)
    })

  const add = () =>
    update((d) => {
      d.installments.push({
        id: uid('i'),
        item: '',
        card: '',
        currency: 'SGD',
        monthly: 0,
        startMonthId: d.months[d.months.length - 1].id,
        months: 12,
      })
    })

  const paymentNo = (inst: Installment, monthId: string) => {
    if (!installmentActive(inst, s.months, monthId)) return ''
    const start = s.months.findIndex((m) => m.id === inst.startMonthId)
    const idx = s.months.findIndex((m) => m.id === monthId)
    return `${idx - start + 1}/${inst.months}`
  }

  return (
    <div className="sheet-wrap">
      <table className="sheet inst">
        <thead>
          <tr>
            <th className="label">Item</th>
            <th>Card</th>
            <th>Currency</th>
            <th>Monthly</th>
            <th>First month</th>
            <th>Months</th>
            {s.months.map((m) => (
              <th key={m.id} className="month small">
                {monthLabel(m)}
              </th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {s.installments.length === 0 && (
            <tr>
              <td colSpan={7 + s.months.length} className="muted empty">
                No installments yet. Add one and its monthly amount shows up as a line in the Tracker.
              </td>
            </tr>
          )}
          {s.installments.map((i) => (
            <tr key={i.id}>
              <td className="label item">
                <input
                  value={i.item}
                  placeholder="e.g. Laptop"
                  onChange={(e) => edit(i.id, (x) => (x.item = e.target.value))}
                />
              </td>
              <td>
                <input
                  value={i.card}
                  placeholder="e.g. CC: DBS SG"
                  onChange={(e) => edit(i.id, (x) => (x.card = e.target.value))}
                />
              </td>
              <td>
                <select
                  value={i.currency}
                  onChange={(e) => edit(i.id, (x) => (x.currency = e.target.value as Currency))}
                >
                  <option value="SGD">SGD</option>
                  <option value="PHP">PHP</option>
                </select>
              </td>
              <td>
                <NumInput value={i.monthly} onChange={(v) => edit(i.id, (x) => (x.monthly = v))} />
              </td>
              <td>
                <select
                  value={i.startMonthId}
                  onChange={(e) => edit(i.id, (x) => (x.startMonthId = e.target.value))}
                >
                  {s.months.map((m) => (
                    <option key={m.id} value={m.id}>
                      {monthLabel(m)}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <NumInput
                  value={i.months}
                  onChange={(v) => edit(i.id, (x) => (x.months = Math.max(0, Math.round(v))))}
                />
              </td>
              {s.months.map((m) => (
                <td key={m.id} className={`cell center ${installmentActive(i, s.months, m.id) ? '' : 'muted'}`}>
                  {installmentActive(i, s.months, m.id) ? (
                    <>
                      <div>{fmt(i.monthly, i.currency)}</div>
                      <div className="small muted">{paymentNo(i, m.id)}</div>
                    </>
                  ) : (
                    '–'
                  )}
                </td>
              ))}
              <td>
                <button
                  className="icon danger"
                  title="Remove installment"
                  onClick={() => update((d) => void (d.installments = d.installments.filter((x) => x.id !== i.id)))}
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
          <tr>
            <td colSpan={6}>
              <button className="ghost small" onClick={add}>
                + Add installment
              </button>
            </td>
            <td colSpan={s.months.length + 1} />
          </tr>
          {(['SGD', 'PHP'] as Currency[]).map((c) => (
            <tr key={c} className="inst-total">
              <td colSpan={6} className="label total">
                Total this month ({c})
              </td>
              {s.months.map((m) => (
                <td key={m.id} className="cell total-val center">
                  {fmt(installmentTotal(s, m.id, c), c)}
                </td>
              ))}
              <td />
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small note">
        Months come from the Tracker. If an installment runs past the last month, add more months on the Tracker tab.
      </p>
    </div>
  )
}
