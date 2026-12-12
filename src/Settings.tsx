import type { ReactNode } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { NumInput } from './NumInput'
import type { Update } from './App'
import { curSymbol } from './format'
import { activeGroups, activeSections, removeBill, removeGroup, removeSection, uid } from './state'
import type { BillMode, Currency, TrackerState } from './types'

/* ---------------- A drag-and-drop list with fixed headings ---------------- */

interface FlatItem {
  id: string
  header?: boolean
  label: string
  render: (handle: ReactNode) => ReactNode
}

function FlatSortable({ items, onMove }: { items: FlatItem[]; onMove: (ids: string[]) => void }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = items.map((i) => i.id)
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = ids.indexOf(String(active.id))
    const to = ids.indexOf(String(over.id))
    if (from < 0 || to < 0) return
    onMove(arrayMove(ids, from, to))
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <ul className="sort-list">
          {items.map((it) => (
            <SortItem key={it.id} item={it} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

function SortItem({ item }: { item: FlatItem }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: item.header ? { draggable: true, droppable: false } : false,
  })
  const style = { transform: CSS.Translate.toString(transform), transition }
  const handle = item.header ? null : (
    <button
      type="button"
      ref={setActivatorNodeRef}
      className="drag-handle"
      aria-label={`Drag ${item.label}`}
      {...attributes}
      {...listeners}
    >
      ⠿
    </button>
  )
  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`sort-item ${item.header ? 'sort-header' : ''} ${isDragging ? 'dragging' : ''}`}
    >
      {item.render(handle)}
    </li>
  )
}

/** Puts each item under the nearest heading above it, in the new order. */
function regroup(ids: string[], prefix: string): { id: string; parent: string }[] {
  const firstHeader = ids.find((x) => x.startsWith(prefix))
  let parent = firstHeader ? firstHeader.slice(prefix.length) : ''
  const out: { id: string; parent: string }[] = []
  for (const id of ids) {
    if (id.startsWith(prefix)) parent = id.slice(prefix.length)
    else out.push({ id, parent })
  }
  return out
}

/* ---------------- Settings page ---------------- */

const MODES: { value: BillMode; label: string }[] = [
  { value: 'monthly', label: 'Type each month' },
  { value: 'fixed', label: 'Same every month' },
  { value: 'card', label: 'Card: sum of installments' },
]

export function SettingsView({ s, update }: { s: TrackerState; update: Update }) {
  const sectionName = (id: string) => s.sections.find((x) => x.id === id)?.name ?? ''
  const groups = activeGroups(s)
  const sections = activeSections(s)

  /* Sections */
  const sectionItems: FlatItem[] = sections.map((sec) => {
    const used = groups.some((g) => g.sectionId === sec.id)
    return {
      id: sec.id,
      label: sec.name,
      render: (handle) => (
        <div className="set-row">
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
          <button
            className="icon-btn danger"
            disabled={used}
            title={used ? 'Move or remove its groups first' : 'Remove section'}
            aria-label={`Remove ${sec.name}`}
            onClick={() => update((d) => removeSection(d, sec.id))}
          >
            🗑
          </button>
        </div>
      ),
    }
  })

  /* Groups, under their section headings */
  const groupItems: FlatItem[] = sections.flatMap((sec) => [
    {
      id: 'sec:' + sec.id,
      header: true,
      label: sec.name,
      render: () => (
        <div className="set-head">
          <span>{sec.name || 'Untitled section'}</span>
          <button
            className="link small"
            onClick={() =>
              update((d) => {
                d.groups.push({ id: uid('g'), name: 'New group', currency: 'PHP', sectionId: sec.id })
              })
            }
          >
            + Group
          </button>
        </div>
      ),
    },
    ...groups
      .filter((g) => g.sectionId === sec.id)
      .map<FlatItem>((g) => {
        const used = s.rows.some((r) => r.groupId === g.id && !r.archived)
        return {
          id: g.id,
          label: g.name,
          render: (handle) => (
            <div className="set-row">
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
                className="small-select"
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
              <button
                className="icon-btn danger"
                disabled={used}
                title={used ? 'Move or remove its bills first' : 'Remove group'}
                aria-label={`Remove ${g.name}`}
                onClick={() => update((d) => removeGroup(d, g.id))}
              >
                🗑
              </button>
            </div>
          ),
        }
      }),
  ])

  /* Bills, under their group headings */
  const billItems: FlatItem[] = groups.flatMap((g) => [
    {
      id: 'grp:' + g.id,
      header: true,
      label: g.name,
      render: () => (
        <div className="set-head">
          <span>
            {sectionName(g.sectionId)} › {g.name || 'Untitled group'} <span className="cur-tag">{g.currency}</span>
          </span>
          <button
            className="link small"
            onClick={() =>
              update((d) => {
                d.rows.push({ id: uid('r'), label: 'New bill', groupId: g.id, mode: 'monthly', defaultAmount: 0 })
              })
            }
          >
            + Bill
          </button>
        </div>
      ),
    },
    ...s.rows
      .filter((r) => r.groupId === g.id && !r.archived)
      .map<FlatItem>((r) => ({
        id: r.id,
        label: r.label,
        render: (handle) => (
          <div className="set-bill">
            <div className="set-row">
              {handle}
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
              <button
                className="icon-btn danger"
                aria-label={`Remove ${r.label}`}
                onClick={() => update((d) => removeBill(d, r.id))}
              >
                🗑
              </button>
            </div>
            <div className="set-opts">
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
              <select
                aria-label={`Move ${r.label} to`}
                value={g.id}
                onChange={(e) =>
                  update((d) => {
                    const i = d.rows.findIndex((y) => y.id === r.id)
                    if (i < 0) return
                    const [x] = d.rows.splice(i, 1)
                    x.groupId = e.target.value
                    d.rows.push(x)
                  })
                }
              >
                {groups.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id === g.id ? 'Move to…' : `${sectionName(o.sectionId)} › ${o.name}`}
                  </option>
                ))}
              </select>
            </div>
            {r.mode === 'card' && (
              <p className="muted small set-note">Adds up the installments you link to this card each month.</p>
            )}
          </div>
        ),
      })),
  ])

  return (
    <main className="settings">
      <section className="card set-card">
        <h2>Monthly income</h2>
        <p className="muted small">
          Copied into each new month. This month and later ones follow it unless you changed them on the Bills page.
        </p>
        <label className="amount wide">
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
      </section>

      <section className="card set-card">
        <h2>Bills</h2>
        <p className="muted small">
          Hold ⠿ and drag to reorder. Drop a bill under another group to move it there. "Same every month" amounts
          are copied into each new month. Changes here reach this month and later ones; months that are over keep
          what they had.
        </p>
        <FlatSortable
          items={billItems}
          onMove={(ids) =>
            update((d) => {
              const placed = regroup(ids, 'grp:')
              const byId = new Map(d.rows.map((r) => [r.id, r]))
              const moved = placed.flatMap(({ id, parent }) => {
                const r = byId.get(id)
                if (!r) return []
                r.groupId = parent
                return [r]
              })
              d.rows = [...moved, ...d.rows.filter((r) => !moved.includes(r))]
            })
          }
        />
      </section>

      <section className="card set-card">
        <h2>Groups</h2>
        <p className="muted small">Like Singapore or Philippines. Drag to reorder or to move under another section.</p>
        <FlatSortable
          items={groupItems}
          onMove={(ids) =>
            update((d) => {
              const placed = regroup(ids, 'sec:')
              const byId = new Map(d.groups.map((g) => [g.id, g]))
              const moved = placed.flatMap(({ id, parent }) => {
                const g = byId.get(id)
                if (!g) return []
                g.sectionId = parent
                return [g]
              })
              d.groups = [...moved, ...d.groups.filter((g) => !moved.includes(g))]
            })
          }
        />
      </section>

      <section className="card set-card">
        <h2>Sections</h2>
        <p className="muted small">The headings on the Bills page, like Fixed.</p>
        <FlatSortable
          items={sectionItems}
          onMove={(ids) =>
            update((d) => {
              const byId = new Map(d.sections.map((x) => [x.id, x]))
              const moved = ids.flatMap((id) => (byId.get(id) ? [byId.get(id)!] : []))
              d.sections = [...moved, ...d.sections.filter((x) => !moved.includes(x))]
            })
          }
        />
        <button
          className="add-btn"
          onClick={() =>
            update((d) => {
              d.sections.push({ id: uid('s'), name: 'New section' })
            })
          }
        >
          + Add section
        </button>
      </section>
    </main>
  )
}
