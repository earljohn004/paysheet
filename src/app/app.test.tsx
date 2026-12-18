// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import App from '@/app/app'
import { useTracker } from '@/hooks/use-tracker'
import { createMonth, currentKey, initialState } from '@/lib/state'

vi.mock('@/hooks/use-tracker', () => ({ useTracker: vi.fn() }))
vi.mock('@/features/rates/hooks/use-live-rate', () => ({
  useLiveRate: () => ({ status: 'live', fetchLive: vi.fn(), setManual: vi.fn() }),
}))

afterEach(cleanup)

function setup(path: string, opts: { signedIn?: boolean; withMonth?: boolean; loaded?: boolean } = {}) {
  const { signedIn = true, withMonth = true, loaded = true } = opts
  const s = initialState()
  if (withMonth) createMonth(s, currentKey())
  const update = vi.fn()
  vi.mocked(useTracker).mockReturnValue({
    signedIn,
    onSignedIn: vi.fn(),
    s: loaded ? s : null,
    loadError: '',
    saveStatus: 'saved',
    update,
    logOut: vi.fn(),
  } as unknown as ReturnType<typeof useTracker>)
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
  return { update }
}

describe('routing', () => {
  it.each([
    ['/', /^Bills/],
    ['/nope', /^Bills/],
    ['/bills', /^Bills/],
    ['/installments', /^Installments/],
    ['/settings', /^Settings/],
  ])('%s activates the matching tab', (path, name) => {
    setup(path)
    expect(screen.getByRole('link', { current: 'page' }).textContent).toMatch(name)
  })
})

describe('auth and loading gates', () => {
  it('shows the sign-in form and no tabs when signed out', () => {
    setup('/bills', { signedIn: false, loaded: false })
    expect(screen.queryByRole('link', { name: /Bills/ })).toBeNull()
    expect(screen.getByLabelText(/Password/)).toBeTruthy()
  })

  it('shows no tabs while state is loading', () => {
    setup('/bills', { loaded: false })
    expect(screen.queryByRole('link', { name: /Bills/ })).toBeNull()
  })
})

describe('bills route', () => {
  it('offers to create a month that has no entry', () => {
    const { update } = setup('/bills', { withMonth: false })
    fireEvent.click(screen.getByRole('button', { name: /^Create / }))
    expect(update).toHaveBeenCalledTimes(1)
  })
})
