// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addMonths, createMonth, currentKey, initialState } from '@/lib/state'
import type { TrackerState, Update } from '@/types/tracker'
import { useLiveRate } from './use-live-rate'

let state: TrackerState
const update: Update = (fn) => {
  const d = structuredClone(state)
  fn(d)
  state = d
}
const stubRates = (body: unknown) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: async () => body }))

beforeEach(() => {
  state = initialState()
  stubRates({ rates: { PHP: 42.123456 } })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('useLiveRate', () => {
  it('starts loading', () => {
    const { result } = renderHook(() => useLiveRate(update))
    expect(result.current.status).toBe('loading')
  })

  it('fetchLive rounds to 4 decimals and sets the Settings rate', async () => {
    const { result } = renderHook(() => useLiveRate(update))
    await act(() => result.current.fetchLive())
    expect(state.rate).toBe(42.1235)
    expect(result.current.status).toBe('live')
  })

  it('fetchLive also sets an existing month, never creates one', async () => {
    const key = currentKey()
    update((d) => createMonth(d, key))
    const { result } = renderHook(() => useLiveRate(update))
    await act(() => result.current.fetchLive(key))
    expect(state.months[key].rate).toBe(42.1235)
    await act(() => result.current.fetchLive(addMonths(key, 1)))
    expect(state.months[addMonths(key, 1)]).toBeUndefined()
  })

  it('fails on a payload without a numeric PHP rate', async () => {
    stubRates({ rates: { PHP: '42' } })
    const before = state.rate
    const { result } = renderHook(() => useLiveRate(update))
    await act(() => result.current.fetchLive())
    expect(result.current.status).toBe('failed')
    expect(state.rate).toBe(before)
  })

  it('fails when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    const { result } = renderHook(() => useLiveRate(update))
    await act(() => result.current.fetchLive())
    await waitFor(() => expect(result.current.status).toBe('failed'))
  })

  it('setManual sets the Settings rate', () => {
    const { result } = renderHook(() => useLiveRate(update))
    act(() => result.current.setManual(50))
    expect(state.rate).toBe(50)
    expect(result.current.status).toBe('manual')
  })

  it('setManual on a past month leaves the Settings rate alone', () => {
    const past = addMonths(currentKey(), -2)
    update((d) => createMonth(d, past))
    const before = state.rate
    const { result } = renderHook(() => useLiveRate(update))
    act(() => result.current.setManual(50, past))
    expect(state.months[past].rate).toBe(50)
    expect(state.rate).toBe(before)
  })
})
