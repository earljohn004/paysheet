import { useState } from 'react'
import { Navigate, NavLink, Route, Routes, useMatch, useNavigate } from 'react-router'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Logo } from '@/components/logo'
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
import { cx } from '@/utils/cx'
import styles from './app.module.css'

export default function App() {
  const navigate = useNavigate()
  const onSettings = useMatch('/settings') !== null
  const [month, setMonth] = useState<MonthKey>(currentKey)
  const [cardFilter, setCardFilter] = useState('all')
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
        {!loadError && (
          <div className={styles.loadLogo}>
            <Logo size={72} />
          </div>
        )}
        <p className={styles.loadMsg}>{loadError ? `Couldn't open your saved data: ${loadError}` : 'Opening Paysheet…'}</p>
      </div>
    )
  }

  return (
    <div className="app">
      <header className={styles.top}>
        <div className={styles.topRow}>
          <h1>
            <Logo lockup size={44} label="Paysheet" />
          </h1>
          <RateChip
            rate={onSettings ? s.rate : monthRate(s, month)}
            status={rate.status}
            onChange={(v) => rate.setManual(v, onSettings ? undefined : month)}
            onLive={() => rate.fetchLive(onSettings ? undefined : month)}
          />
        </div>
        <nav className={styles.tabs}>
          <NavLink to="/bills">Bills</NavLink>
          <NavLink to="/installments">
            Installments
            {s.installments.length > 0 && <span className={styles.badge}>{s.installments.length}</span>}
          </NavLink>
          <NavLink to="/settings">Settings</NavLink>
        </nav>
      </header>

      {!onSettings && <MonthNav month={month} known={Object.keys(s.months)} onChange={goTo} />}

      <Routes>
        <Route
          path="/bills"
          element={
            hasMonth(s, month) ? (
              <MonthView
                s={s}
                month={month}
                update={update}
                openInstallments={(card) => {
                  setCardFilter(card)
                  navigate('/installments')
                }}
                openSettings={() => navigate('/settings')}
              />
            ) : (
              <main>
                <section className={cx('card', styles.noEntry)}>
                  <strong>No entry for {keyLabel(month)} yet</strong>
                  <p className="muted small">
                    Creating it copies your bills from Settings, with their "Same every month" amounts, your income
                    and today's rate. Changes you make later in Settings won't touch it once the month is over.
                  </p>
                  <button className="primary-btn" onClick={() => create(month)}>
                    Create {keyLabel(month)}
                  </button>
                </section>
              </main>
            )
          }
        />
        <Route
          path="/installments"
          element={<InstallmentsView s={s} month={month} update={update} cardFilter={cardFilter} onCardFilter={setCardFilter} />}
        />
        <Route path="/settings" element={<SettingsView s={s} update={update} />} />
        <Route path="*" element={<Navigate to="/bills" replace />} />
      </Routes>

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
