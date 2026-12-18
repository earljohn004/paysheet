import { useState, type FormEvent } from 'react'
import { Logo } from '@/components/logo'
import { cx } from '@/utils/cx'
import styles from './sign-in.module.css'
import { signIn } from '@/lib/db'

export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setPending(true)
    setError('')
    try {
      await signIn(email, password)
      onSignedIn()
    } catch (err) {
      setError((err as { status?: number })?.status === 400 ? 'Wrong email or password.' : String((err as Error)?.message ?? err))
      setPending(false)
    }
  }

  return (
    <div className="app">
      <form className={cx('card', styles.signIn)} onSubmit={submit}>
        <Logo size={56} />
        <h1>Paysheet</h1>
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            autoComplete="username"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className={styles.signInError} role="alert">
            {error}
          </p>
        )}
        <button className="primary-btn" type="submit" disabled={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
