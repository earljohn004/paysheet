// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptySnapshot, isSignedIn, openRepository, signOut } from '@/lib/db'
import { addBill, createMonth, currentKey } from '@/lib/state'
import { useTracker } from './use-tracker'

vi.mock('@/lib/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  isSignedIn: vi.fn(),
  openRepository: vi.fn(),
  signOut: vi.fn(),
}))

const repo = { label: 'fake', load: vi.fn(), apply: vi.fn() }
const setup = () => {
  const onLoad = vi.fn()
  return { onLoad, ...renderHook(() => useTracker({ onLoad })) }
}
const loaded = async (h: ReturnType<typeof setup>) => {
  await waitFor(() => expect(h.result.current.s).not.toBeNull())
}

beforeEach(() => {
  vi.clearAllMocks()
  repo.load.mockReset().mockResolvedValue(emptySnapshot())
  repo.apply.mockReset().mockResolvedValue(undefined)
  vi.mocked(isSignedIn).mockReturnValue(true)
  vi.mocked(openRepository).mockResolvedValue(repo)
})

afterEach(() => vi.restoreAllMocks())

describe('useTracker', () => {
  it('stays idle when signed out', () => {
    vi.mocked(isSignedIn).mockReturnValue(false)
    const { result } = setup()
    expect(result.current.signedIn).toBe(false)
    expect(result.current.s).toBeNull()
    expect(openRepository).not.toHaveBeenCalled()
  })

  it('seeds initialState from an empty snapshot and calls onLoad once', async () => {
    const h = setup()
    await loaded(h)
    const s = h.result.current.s!
    expect(s.sections.length).toBeGreaterThan(0)
    expect(s.groups.length).toBeGreaterThan(0)
    expect(s.rows.length).toBeGreaterThan(0)
    expect(s.months).toEqual({})
    expect(h.onLoad).toHaveBeenCalledTimes(1)
    expect(h.onLoad).toHaveBeenCalledWith(s)
  })

  it('update syncs open months with new bills', async () => {
    const h = setup()
    await loaded(h)
    const key = currentKey()
    act(() => h.result.current.update((d) => createMonth(d, key)))
    let id = ''
    act(() => h.result.current.update((d) => void (id = addBill(d, d.groups[0].id))))
    expect(h.result.current.s!.months[key].bills[id]).toBeDefined()
  })

  it('saves a change once and reports saved', async () => {
    const h = setup()
    await loaded(h)
    // First load persists the seed state; wait for it, then count the change on its own.
    await waitFor(() => expect(repo.apply).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(h.result.current.saveStatus).toBe('saved'))
    repo.apply.mockClear()
    act(() => h.result.current.update((d) => void (d.rate = 50)))
    await waitFor(() => expect(repo.apply).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(h.result.current.saveStatus).toBe('saved'))
    expect(repo.apply).toHaveBeenCalledTimes(1)
    expect(Object.keys(repo.apply.mock.calls[0][0]).length).toBeGreaterThan(0)
  })

  it('signs out when saving fails with 401', async () => {
    repo.apply.mockRejectedValue({ status: 401 })
    const h = setup()
    await loaded(h)
    act(() => h.result.current.update((d) => void (d.rate = 50)))
    await waitFor(() => expect(h.result.current.signedIn).toBe(false))
  })

  it('reports error when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    repo.apply.mockRejectedValue(new Error('down'))
    const h = setup()
    await loaded(h)
    act(() => h.result.current.update((d) => void (d.rate = 50)))
    await waitFor(() => expect(h.result.current.saveStatus).toBe('error'))
  })

  it('signs out when opening the repository fails with 401', async () => {
    vi.mocked(openRepository).mockRejectedValue({ status: 401 })
    const { result } = setup()
    await waitFor(() => expect(result.current.signedIn).toBe(false))
  })

  it('exposes other load errors', async () => {
    vi.mocked(openRepository).mockRejectedValue(new Error('boom'))
    const { result } = setup()
    await waitFor(() => expect(result.current.loadError).toBe('boom'))
    expect(result.current.signedIn).toBe(true)
  })

  it('logOut clears state and session', async () => {
    const h = setup()
    await loaded(h)
    act(() => h.result.current.logOut())
    expect(signOut).toHaveBeenCalled()
    expect(h.result.current.s).toBeNull()
    expect(h.result.current.signedIn).toBe(false)
  })
})
