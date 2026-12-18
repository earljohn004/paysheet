import { describe, expect, it } from 'vitest'
import { addMonths, createMonth, currentKey, initialState, setRate } from '@/lib/state'

describe('setRate', () => {
  const build = () => {
    const d = initialState()
    const open = currentKey()
    const past = addMonths(open, -12)
    createMonth(d, open)
    createMonth(d, past)
    d.rate = 40
    d.months[open].rate = 40
    d.months[past].rate = 40
    return { d, open, past }
  }

  it('sets only the Settings rate without a month', () => {
    const { d, open } = build()
    setRate(d, undefined, 50)
    expect(d.rate).toBe(50)
    expect(d.months[open].rate).toBe(40)
  })

  it('sets the month and Settings rate for an open month', () => {
    const { d, open } = build()
    setRate(d, open, 50)
    expect([d.rate, d.months[open].rate]).toEqual([50, 50])
  })

  it('sets only the month rate for a past month', () => {
    const { d, past } = build()
    setRate(d, past, 50)
    expect(d.months[past].rate).toBe(50)
    expect(d.rate).toBe(40)
  })

  it('sets the Settings rate for a month with no entry', () => {
    const { d } = build()
    setRate(d, addMonths(currentKey(), 24), 50)
    expect(d.rate).toBe(50)
  })
})
