import type { PaysheetRepository } from './repository'

export type { PaysheetRepository } from './repository'
export { diff, isEmpty } from './diff'
export { emptySnapshot, fromSnapshot, toSnapshot } from './mapper'

/**
 * The storage the app uses. Today: this browser. When TrailBase is ready, return
 * a TrailBaseRepository here (see src/db/trailbase.ts) instead.
 */
export async function openRepository(): Promise<PaysheetRepository> {
  const { BrowserRepository } = await import('./browser')
  return BrowserRepository.open()
}
