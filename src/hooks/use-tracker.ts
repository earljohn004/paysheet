import { useEffect, useEffectEvent, useRef, useState } from 'react'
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
import { initialState, syncOpenMonths } from '@/lib/state'
import type { TrackerState, Update } from '@/types/tracker'

export type SaveStatus = 'saved' | 'saving' | 'error'

const isAuthError = (e: unknown) => [401, 403].includes((e as { status?: number })?.status ?? 0)

/** Loads the tracker after sign-in and saves every change to the repository. */
export function useTracker({ onLoad }: { onLoad: (s: TrackerState) => void }) {
  const [signedIn, setSignedIn] = useState(isSignedIn)
  const [s, setS] = useState<TrackerState | null>(null)
  const [loadError, setLoadError] = useState('')
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const repo = useRef<PaysheetRepository | null>(null)
  const saved = useRef(emptySnapshot())
  const queue = useRef<Promise<void>>(Promise.resolve())
  const loaded = useEffectEvent(onLoad)

  const update: Update = (fn) =>
    setS((prev) => {
      if (!prev) return prev
      const draft = structuredClone(prev)
      fn(draft)
      syncOpenMonths(prev, draft)
      return draft
    })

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
        loaded(state)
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

  return { signedIn, onSignedIn: () => setSignedIn(true), s, loadError, saveStatus, update, logOut }
}
