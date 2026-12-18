import { useState } from 'react'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { MonthNav } from '@/components/month-nav'
import { SignIn } from '@/features/auth/components/sign-in'
import { InstallmentsView } from '@/features/installments/components/installments-view'
import { MonthView } from '@/features/bills/components/month-view'
import { RateChip } from '@/features/rates/components/rate-chip'
import { useLiveRate } from '@/features/rates/hooks/use-live-rate'
import { SettingsView } from '@/features/settings/components/settings-view'
import { useTracker } from '@/hooks/use-tracker'
import { createMonth, currentKey, hasMonth, keyLabel, monthRate } from '@/lib/state'
import type { MonthKey } from '@/types/tracker'

type View = 'month' | 'installments' | 'settings'

export default function App() {
  const [view, setView] = useState<View>('month')
  const [month, setMonth] = useState<MonthKey>(currentKey)
  const [ask, setAsk] = useState<MonthKey | null>(null)

  const { signedIn, onSignedIn, s, loadError, saveStatus, update, logOut } = useTracker({
    onLoad: (state) => {
      if (!hasMonth(state, currentKey())) setAsk(currentKey())
      rate.fetchLive()
    },
  })
  const rate = useLiveRate(update)

  const goTo = (key: MonthKey) => {
    setMonth(key)
    if (s && !hasMonth(s, key)) setAsk(key)
  }

  const create = (key: MonthKey) => {
    update((d) => createMonth(d, key))
    setAsk(null)
  }

  if (!signedIn) return <SignIn onSignedIn={onSignedIn} />

  if (!s) {
    return (
      <div className="app">
        <p className="load-msg">{loadError ? `Couldn't open your saved data: ${loadError}` : 'Opening Paysheet…'}</p>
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
            status={rate.status}
            onChange={(v) => rate.setManual(v, view === 'settings' ? undefined : month)}
            onLive={() => rate.fetchLive(view === 'settings' ? undefined : month)}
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
