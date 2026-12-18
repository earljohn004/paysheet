import { useState } from 'react'
import type { MonthKey, Update } from '@/types/tracker'
import { setRate } from '@/lib/state'
import type { RateStatus } from '../components/rate-chip'

/** Live SGD→PHP rate and manual edits; both write through `update`. */
export function useLiveRate(update: Update) {
  const [status, setStatus] = useState<RateStatus>('loading')

  /** Live rate: becomes the Settings rate, and the viewed month's rate when asked */
  const fetchLive = async (month?: MonthKey) => {
    setStatus('loading')
    try {
      const res = await fetch('https://open.er-api.com/v6/latest/SGD')
      const data = await res.json()
      const php = data?.rates?.PHP
      if (typeof php !== 'number') throw new Error('no rate')
      const rate = Math.round(php * 10000) / 10000
      update((d) => {
        d.rate = rate
        if (month && d.months[month]) d.months[month].rate = rate
      })
      setStatus('live')
    } catch {
      setStatus('failed')
    }
  }

  const setManual = (rate: number, month?: MonthKey) => {
    update((d) => setRate(d, month, rate))
    setStatus('manual')
  }

  return { status, fetchLive, setManual }
}
