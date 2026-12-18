import { useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { MonthNav } from '@/components/month-nav'
import { SignIn } from '@/features/auth/components/sign-in'
import { InstallmentsView } from '@/features/installments/components/installments-view'
import { MonthView } from '@/features/bills/components/month-view'
import { RateChip, type RateStatus } from '@/features/rates/components/rate-chip'
import { SettingsView } from '@/features/settings/components/settings-view'
import {
  diff,
  emptySnapshot,
  fromSnapshot,
  isEmpty,
  isSignedIn,
  openRepository,
  signOut,
  toSnapshot,
  type PaysheetRepository,
} from '@/lib/db'
import {
  createMonth,
  currentKey,
  hasMonth,
  initialState,
  isOpenMonth,
  keyLabel,
  monthRate,
  syncOpenMonths,
} from '@/lib/state'
import type { MonthKey, TrackerState, Update } from '@/types/tracker'

type View = 'month' | 'installments' | 'settings'
type SaveStatus = 'saved' | 'saving' | 'error'

const isAuthError = (e: unknown) => [401, 403].includes((e as { status?: number })?.status ?? 0)

export default function App() {
  const [signedIn, setSignedIn] = useState(isSignedIn)
  const [s, setS] = useState<TrackerState | null>(null)
  const [loadError, setLoadError] = useState('')
  const [view, setView] = useState<View>('month')
  const [month, setMonth] = useState<MonthKey>(currentKey)
  const [rateStatus, setRateStatus] = useState<RateStatus>('loading')
  const [ask, setAsk] = useState<MonthKey | null>(null)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const repo = useRef<PaysheetRepository | null>(null)
  const saved = useRef(emptySnapshot())
  const queue = useRef<Promise<void>>(Promise.resolve())

  const update: Update = (fn) =>
    setS((prev) => {
      if (!prev) return prev
      const draft = structuredClone(prev)
      fn(draft)
      syncOpenMonths(prev, draft)
      return draft
    })

  /** Live rate: becomes the Settings rate, and the viewed month's rate when asked */
  const fetchRate = async (forMonth?: MonthKey) => {
    setRateStatus('loading')
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/SGD')
      const data = await res.json()
      const php = data?.rates?.PHP
      if (typeof php !== 'number') throw new Error('no rate')
      const rate = Math.round(php * 10000) / 10000
      update((d) => {
        d.rate = rate
        if (forMonth && d.months[forMonth]) d.months[forMonth].rate = rate
      })
      setRateStatus('live')
    } catch {
      setRateStatus('failed')
    }
  }

  /* Load after sign-in */
  useEffect(() => {
    if (!signedIn) return
    let live = true
    openRepository()
      .then(async (r) => {
        const snap = await r.load()
        if (!live) return
        repo.current = r
        saved.current = snap
        const state = fromSnapshot(snap) ?? initialState()
        setS(state)
        if (!hasMonth(state, currentKey())) setAsk(currentKey())
        fetchRate()
      })
      .catch((e) => {
        if (!live) return
        if (isAuthError(e)) setSignedIn(false)
        else setLoadError(String(e?.message ?? e))
      })
    return () => {
      live = false
    }
  }, [signedIn])

  /* Save every change */
  useEffect(() => {
    const r = repo.current
    if (!s || !r) return
    const next = toSnapshot(s)
    const changes = diff(saved.current, next)
    if (isEmpty(changes)) return
    saved.current = next
    setSaveStatus('saving')
    queue.current = queue.current
      .then(() => r.apply(changes))
      .then(() => setSaveStatus('saved'))
      .catch((e) => {
        if (isAuthError(e)) return setSignedIn(false)
        console.error(e)
        setSaveStatus('error')
      })
  }, [s])

  const logOut = () => {
    signOut()
    repo.current = null
    saved.current = emptySnapshot()
    setS(null)
    setLoadError('')
    setSignedIn(false)
  }

  const goTo = (key: MonthKey) => {
    setMonth(key)
    if (s && !hasMonth(s, key)) setAsk(key)
  }

  const create = (key: MonthKey) => {
    update((d) => createMonth(d, key))
    setAsk(null)
  }

  if (!signedIn) return <SignIn onSignedIn={() => setSignedIn(true)} />

  if (!s) {
    return (
      <div className="app">
        <p className="loading">{loadError ? `Couldn't open your saved data: ${loadError}` : 'Opening Paysheet…'}</p>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="top">
        <div className="top-row">
          <h1>Paysheet</h1>
          <RateChip
            rate={view === 'settings' ? s.rate : monthRate(s, month)}
            status={rateStatus}
            onChange={(v) => {
              update((d) => {
                const m = view === 'settings' ? undefined : d.months[month]
                if (m) m.rate = v
                if (!m || isOpenMonth(month)) d.rate = v
              })
              setRateStatus('manual')
            }}
            onLive={() => fetchRate(view === 'settings' ? undefined : month)}
          />
        </div>
        <nav className="tabs" role="tablist">
          <button role="tab" aria-selected={view === 'month'} onClick={() => setView('month')}>
            Bills
          </button>
          <button role="tab" aria-selected={view === 'installments'} onClick={() => setView('installments')}>
            Installments
            {s.installments.length > 0 && <span className="badge">{s.installments.length}</span>}
          </button>
          <button role="tab" aria-selected={view === 'settings'} onClick={() => setView('settings')}>
            Settings
          </button>
        </nav>
      </header>

      {view !== 'settings' && <MonthNav month={month} known={Object.keys(s.months)} onChange={goTo} />}

      {view === 'month' &&
        (hasMonth(s, month) ? (
          <MonthView
            s={s}
            month={month}
            update={update}
            openInstallments={() => setView('installments')}
            openSettings={() => setView('settings')}
          />
        ) : (
          <main>
            <section className="card no-entry">
              <strong>No entry for {keyLabel(month)} yet</strong>
              <p className="muted small">
                Creating it copies your bills from Settings, with their "Same every month" amounts, your income and
                today's rate. Changes you make later in Settings won't touch it once the month is over.
              </p>
              <button className="primary-btn" onClick={() => create(month)}>
                Create {keyLabel(month)}
              </button>
            </section>
          </main>
        ))}
      {view === 'installments' && <InstallmentsView s={s} month={month} update={update} />}
      {view === 'settings' && <SettingsView s={s} update={update} />}

      <footer>
        {saveStatus === 'error'
          ? "Couldn't save the last change."
          : saveStatus === 'saving'
            ? 'Saving…'
            : 'Synced to your Paysheet server.'}{' '}
        <button className="link small" onClick={logOut}>
          Sign out
        </button>
      </footer>

      {ask && (
        <ConfirmDialog
          title={`Create a ${keyLabel(ask)} entry?`}
          body={`${keyLabel(ask)} will get its own copy of your bills and amounts from Settings. Changing a bill later won't change months that are already over.`}
          confirm="Create"
          onConfirm={() => create(ask)}
          onCancel={() => setAsk(null)}
        />
      )}
    </div>
  )
}
