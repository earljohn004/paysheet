import type { Currency } from '@/types/tracker'

const sign = (n: number) => (n < 0 ? '-' : '')
export const fmtSgd = (n: number) =>
  sign(n) + 'S$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const fmtPhp = (n: number) =>
  sign(Math.round(n)) + '₱' + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 })
export const fmt = (n: number, c: Currency) => (c === 'SGD' ? fmtSgd(n) : fmtPhp(n))
export const curSymbol = (c: Currency) => (c === 'SGD' ? 'S$' : '₱')
