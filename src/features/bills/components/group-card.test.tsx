// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { GroupCard } from './group-card'
import { createMonth, currentKey, initialState, setAmount, setPaid } from '@/lib/state'
import type { TrackerState, Update } from '@/types/tracker'

afterEach(cleanup)

const month = currentKey()

function seed() {
  const s = initialState()
  const row = s.rows.find((r) => r.mode === 'fixed')!
  row.label = 'Electricity'
  createMonth(s, month)
  setAmount(s, month, row.id, 50)
  setPaid(s, month, row.id, true)
  // A second unpaid bill keeps the group from collapsing as "all paid".
  const other = s.rows.find((r) => r.groupId === row.groupId && r.id !== row.id && r.mode !== 'card')!
  setAmount(s, month, other.id, 10)
  return { s, group: s.groups.find((g) => g.id === row.groupId)! }
}

function Harness({ init, group }: { init: TrackerState; group: TrackerState['groups'][number] }) {
  const [s, setS] = useState(init)
  const update: Update = (fn) =>
    setS((prev) => {
      const draft = structuredClone(prev)
      fn(draft)
      return draft
    })
  return <GroupCard s={s} month={month} group={group} filter="all" update={update} openInstallments={() => {}} />
}

describe('unmarking a paid bill', () => {
  it('offers Undo that restores the paid mark', () => {
    const { s, group } = seed()
    render(<Harness init={s} group={group} />)
    const box = screen.getByRole('checkbox', { name: /Electricity/ })
    expect(box.getAttribute('aria-checked')).toBe('true')

    fireEvent.click(box)
    expect(box.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText('Unmarked Electricity')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(box.getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByText('Unmarked Electricity')).toBeNull()
  })
})
