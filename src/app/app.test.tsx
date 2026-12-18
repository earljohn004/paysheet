// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import App from '@/app/app'
import { useTracker } from '@/hooks/use-tracker'
import { cardRows, createMonth, currentKey, initialState } from '@/lib/state'

vi.mock('@/hooks/use-tracker', () => ({ useTracker: vi.fn() }))
vi.mock('@/features/rates/hooks/use-live-rate', () => ({
  useLiveRate: () => ({ status: 'live', fetchLive: vi.fn(), setManual: vi.fn() }),
}))

afterEach(cleanup)

// jsdom has no <dialog>.showModal.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}

function setup(
  path: string,
  opts: { signedIn?: boolean; withMonth?: boolean; loaded?: boolean; seed?: (s: ReturnType<typeof initialState>) => void } = {},
) {
  const { signedIn = true, withMonth = true, loaded = true, seed } = opts
  const s = initialState()
  if (withMonth) createMonth(s, currentKey())
  seed?.(s)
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
    expect(screen.getByText(/Opening Paysheet/)).toBeTruthy()
    expect(document.querySelector('img[src$="symbol.svg"]')).toBeTruthy()
  })
})

describe('bills route', () => {
  it('offers to create a month that has no entry', () => {
    const { update } = setup('/bills', { withMonth: false })
    fireEvent.click(screen.getByRole('button', { name: /^Create / }))
    expect(update).toHaveBeenCalledTimes(1)
  })
})

describe('installments', () => {
  const inst = (id: string, cardRowId: string) => ({
    id,
    item: `Item ${id}`,
    cardRowId,
    currency: 'SGD' as const,
    monthly: 10,
    start: currentKey(),
    months: 3,
  })

  it("opens Installments filtered to a card from the card's bill", () => {
    let second = ''
    setup('/bills', {
      seed: (s) => {
        const [a, b] = cardRows(s)
        second = b.label
        s.installments.push(inst('a', a.id), inst('b', b.id))
      },
    })
    fireEvent.click(screen.getAllByRole('button', { name: /installment/i })[1])
    const radio = screen.getByRole('radio', { checked: true })
    expect(radio.textContent).toContain(second)
  })

  it('asks before removing an installment', () => {
    const { update } = setup('/installments', {
      seed: (s) => void s.installments.push(inst('a', cardRows(s)[0].id)),
    })
    fireEvent.click(screen.getByRole('button', { name: /Item a/ }))
    fireEvent.click(screen.getByRole('button', { name: /Remove…/ }))
    expect(screen.getByText('Remove Item a?')).toBeTruthy()
    expect(update).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(update).toHaveBeenCalledTimes(1)
  })
})
