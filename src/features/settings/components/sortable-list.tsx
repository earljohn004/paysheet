import styles from '../settings.module.css'
import { cx } from '@/utils/cx'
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
import { GripIcon } from '@/components/icons'

/* ---------------- A drag-and-drop list with fixed headings ---------------- */

export interface FlatItem {
  id: string
  header?: boolean
  label: string
  render: (handle: ReactNode) => ReactNode
}

export function FlatSortable({ items, onMove }: { items: FlatItem[]; onMove: (ids: string[]) => void }) {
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
        <ul className={styles.sortList}>
          {items.map((it) => (
            <SortItem key={it.id} item={it} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

export function SortItem({ item }: { item: FlatItem }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: item.header ? { draggable: true, droppable: false } : false,
  })
  const style = { transform: CSS.Translate.toString(transform), transition }
  const handle = item.header ? null : (
    <button
      type="button"
      ref={setActivatorNodeRef}
      className={styles.dragHandle}
      aria-label={`Drag ${item.label}`}
      {...attributes}
      {...listeners}
    >
      <GripIcon />
    </button>
  )
  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cx(styles.sortItem, item.header && styles.sortHeader, isDragging && styles.dragging)}
    >
      {item.render(handle)}
    </li>
  )
}
