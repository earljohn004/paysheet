import { ClientResponseError } from 'pocketbase'
import { pb, PocketBaseRepository } from './pocketbase'
import type { PaysheetRepository } from './repository'

export type { PaysheetRepository } from './repository'
export { diff, isEmpty } from './diff'
export { emptySnapshot, fromSnapshot, toSnapshot } from './mapper'

/** True when a PocketBase session is stored (it may still be expired; load() then fails with 401). */
export function isSignedIn(): boolean {
  return pb.authStore.isValid
}

/** Signs in to the `users` collection; the session is kept in localStorage. */
export async function signIn(email: string, password: string): Promise<void> {
  await pb.collection('users').authWithPassword(email, password)
}

export function signOut(): void {
  pb.authStore.clear()
}

/** Storage on the PocketBase server. Needs a session (see signIn). */
export async function openRepository(): Promise<PaysheetRepository> {
  // A stale token is treated as a guest and would load an empty list; refreshing fails loudly instead.
  try {
    await pb.collection('users').authRefresh()
  } catch (e) {
    if (e instanceof ClientResponseError && (e.status === 401 || e.status === 403)) pb.authStore.clear()
    throw e
  }
  return new PocketBaseRepository(pb)
}
