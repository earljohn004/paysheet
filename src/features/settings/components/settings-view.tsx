import { useState } from 'react'
import styles from '../settings.module.css'
import { cx } from '@/utils/cx'
import { NumInput } from '@/components/num-input'
import { HideAmountsToggle } from '@/components/hide-amounts-toggle'
import { ChevronIcon, TrashIcon } from '@/components/icons'
import { FlatSortable, type FlatItem } from './sortable-list'
import type { BillMode, Currency, TrackerState, Update } from '@/types/tracker'
import { curSymbol } from '@/utils/format'
import {
  activeGroups,
  activeSections,
  addBill,
  addGroup,
  addSection,
  moveBill,
  moveGroup,
  removeBill,
  removeGroup,
  removeSection,
  reorderBills,
  reorderGroups,
  reorderSections,
} from '@/lib/state'

/* ---------------- Settings page ---------------- */

const MODES: { value: BillMode; label: string }[] = [
  { value: 'monthly', label: 'Type each month' },
  { value: 'fixed', label: 'Same every month' },
  { value: 'card', label: 'Card: sum of installments' },
]

const MODE_BADGE: Record<BillMode, string> = { monthly: 'Monthly', fixed: 'Fixed', card: 'Card' }

export function SettingsView({ s, update }: { s: TrackerState; update: Update }) {
  const [openBill, setOpenBill] = useState<string | null>(null)
  const sectionName = (id: string) => s.sections.find((x) => x.id === id)?.name ?? ''
  const groups = activeGroups(s)
  const sections = activeSections(s)

  const billItems = (g: (typeof groups)[number]): FlatItem[] =>
    s.rows
      .filter((r) => r.groupId === g.id && !r.archived)
      .map((r) => {
        const open = openBill === r.id
        return {
          id: r.id,
          label: r.label,
          render: (handle) => (
            <div className={cx(styles.bill, open && styles.billOpen)}>
              <div className={styles.setRow}>
                {handle}
                <button
                  type="button"
                  className={styles.billToggle}
                  aria-expanded={open}
                  onClick={() => setOpenBill(open ? null : r.id)}
                >
                  {r.label || 'Untitled bill'}
                </button>
                <span className={styles.badge}>{MODE_BADGE[r.mode]}</span>
                <ChevronIcon className={cx(styles.chevron, open && styles.chevronOpen)} />
              </div>
              {open && (
                <div className={styles.billBody}>
                  <input
                    className="name-input"
                    value={r.label}
                    aria-label="Bill name"
                    onChange={(e) =>
                      update((d) => {
                        const x = d.rows.find((y) => y.id === r.id)
                        if (x) x.label = e.target.value
                      })
                    }
                  />
                  <div className={styles.setOpts}>
                    <select
                      aria-label={`${r.label} amount type`}
                      value={r.mode}
                      onChange={(e) =>
                        update((d) => {
                          const x = d.rows.find((y) => y.id === r.id)
                          if (x) x.mode = e.target.value as BillMode
                        })
                      }
                    >
                      {MODES.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    {r.mode === 'fixed' && (
                      <label className="amount">
                        <span className="cur">{curSymbol(g.currency)}</span>
                        <NumInput
                          value={r.defaultAmount}
                          ariaLabel={`${r.label} amount every month`}
                          onChange={(v) =>
                            update((d) => {
                              const x = d.rows.find((y) => y.id === r.id)
                              if (x) x.defaultAmount = v
                            })
                          }
                        />
                      </label>
                    )}
                    <label className={styles.dueDay}>
                      Due day
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={31}
                        placeholder="–"
                        aria-label={`${r.label} due day`}
                        value={r.dueDay ?? ''}
                        onChange={(e) =>
                          update((d) => {
                            const x = d.rows.find((y) => y.id === r.id)
                            if (!x) return
                            const n = Math.round(Number(e.target.value))
                            if (!e.target.value || !Number.isFinite(n)) delete x.dueDay
                            else x.dueDay = Math.min(31, Math.max(1, n))
                          })
                        }
                      />
                    </label>
                    <select
                      aria-label={`Move ${r.label} to`}
                      value={g.id}
                      onChange={(e) => update((d) => moveBill(d, r.id, e.target.value))}
                    >
                      {groups.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.id === g.id ? 'Move to…' : `${sectionName(o.sectionId)} › ${o.name}`}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={styles.deleteBill}
                      aria-label={`Remove ${r.label}`}
                      onClick={() => update((d) => removeBill(d, r.id))}
                    >
                      Delete bill
                    </button>
                  </div>
                  {r.mode === 'card' && (
                    <p className={styles.setNote}>Adds up the installments you link to this card each month.</p>
                  )}
                </div>
              )}
            </div>
          ),
        }
      })

  const groupItems = (sec: (typeof sections)[number]): FlatItem[] =>
    groups
      .filter((g) => g.sectionId === sec.id)
      .map((g) => {
        const rows = s.rows.filter((r) => r.groupId === g.id && !r.archived)
        return {
          id: g.id,
          label: g.name,
          render: (handle) => (
            <div className={styles.group}>
              <div className={styles.setRow}>
                {handle}
                <input
                  className="name-input"
                  value={g.name}
                  aria-label="Group name"
                  onChange={(e) =>
                    update((d) => {
                      const x = d.groups.find((y) => y.id === g.id)
                      if (x) x.name = e.target.value
                    })
                  }
                />
                <select
                  className={styles.smallSelect}
                  value={g.currency}
                  aria-label={`${g.name} currency`}
                  onChange={(e) =>
                    update((d) => {
                      const x = d.groups.find((y) => y.id === g.id)
                      if (x) x.currency = e.target.value as Currency
                    })
                  }
                >
                  <option value="SGD">SGD</option>
                  <option value="PHP">PHP</option>
                </select>
                {sections.length > 1 && (
                  <select
                    className={styles.smallSelect}
                    value={sec.id}
                    aria-label={`Move ${g.name} to section`}
                    onChange={(e) => update((d) => moveGroup(d, g.id, e.target.value))}
                  >
                    <option value={sec.id}>Move to…</option>
                    {sections
                      .filter((o) => o.id !== sec.id)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {`Move to ${o.name}`}
                        </option>
                      ))}
                  </select>
                )}
                {rows.length > 0 ? (
                  <span className={styles.count}>
                    {rows.length} {rows.length === 1 ? 'bill' : 'bills'}
                  </span>
                ) : (
                  <button
                    className="icon-btn danger"
                    title="Remove group"
                    aria-label={`Remove ${g.name}`}
                    onClick={() => update((d) => removeGroup(d, g.id))}
                  >
                    <TrashIcon />
                  </button>
                )}
              </div>
              <div className={styles.bills}>
                <FlatSortable
                  items={billItems(g)}
                  onMove={(ids) => update((d) => reorderBills(d, ['grp:' + g.id, ...ids]))}
                />
                <button
                  type="button"
                  className={styles.addInline}
                  onClick={() => update((d) => void addBill(d, g.id))}
                >
                  + Bill in {g.name || 'this group'}
                </button>
              </div>
            </div>
          ),
        }
      })

  const sectionItems: FlatItem[] = sections.map((sec) => {
    const count = groups.filter((g) => g.sectionId === sec.id).length
    return {
      id: sec.id,
      label: sec.name,
      render: (handle) => (
        <div className={styles.section}>
          <div className={cx(styles.setRow, styles.sectionHead)}>
            {handle}
            <input
              className="name-input"
              value={sec.name}
              aria-label="Section name"
              onChange={(e) =>
                update((d) => {
                  const x = d.sections.find((y) => y.id === sec.id)
                  if (x) x.name = e.target.value
                })
              }
            />
            {count > 0 ? (
              <span className={styles.count}>
                {count} {count === 1 ? 'group' : 'groups'}
              </span>
            ) : (
              <button
                className="icon-btn danger"
                title="Remove section"
                aria-label={`Remove ${sec.name}`}
                onClick={() => update((d) => removeSection(d, sec.id))}
              >
                <TrashIcon />
              </button>
            )}
            <button className="pill" onClick={() => update((d) => void addGroup(d, sec.id))}>
              + Group
            </button>
          </div>
          <div className={styles.groups}>
            <FlatSortable
              items={groupItems(sec)}
              onMove={(ids) => update((d) => reorderGroups(d, ['sec:' + sec.id, ...ids]))}
            />
          </div>
        </div>
      ),
    }
  })

  return (
    <main className={styles.settings}>
      <section className={cx('card', styles.setCard)}>
        <div className="row-between">
          <h2>Monthly income</h2>
          <HideAmountsToggle hide={s.hideTotals} update={update} />
        </div>
        <p className={styles.hint}>Copied into each new month unless you change it on the Bills page.</p>
        {s.hideTotals ? (
          <span className="stat-value">S$ ••••</span>
        ) : (
          <label className={cx('stat-input', styles.income)}>
            <span className="cur">S$</span>
            <NumInput
              value={s.defaultIncome}
              ariaLabel="Monthly income in SGD"
              onChange={(v) =>
                update((d) => {
                  d.defaultIncome = v
                })
              }
            />
          </label>
        )}
      </section>

      <section className={cx('card', styles.setCard)}>
        <h2>Bills page layout</h2>
        <p className={styles.hint}>
          Sections › groups › bills, in the order the Bills page shows them. Drag to reorder; use Move to… to change
          parent.
        </p>
        <FlatSortable items={sectionItems} onMove={(ids) => update((d) => reorderSections(d, ids))} />
        <button className="add-btn" onClick={() => update((d) => void addSection(d))}>
          + Add section
        </button>
        <p className={styles.foot}>Changes reach this month and later ones; past months keep what they had.</p>
      </section>
    </main>
  )
}
