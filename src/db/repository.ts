import type { ChangeSet } from './diff'
import type { Snapshot } from './schema'

/**
 * Where Paysheet keeps its data. The app only talks to this, so the storage
 * can change (browser now, TrailBase later) without touching the screens.
 */
export interface PaysheetRepository {
  /** Short name shown in the footer */
  readonly label: string
  /** Every row of every table */
  load(): Promise<Snapshot>
  /** Write one set of changes (all or nothing where the storage allows it) */
  apply(changes: ChangeSet): Promise<void>
}
