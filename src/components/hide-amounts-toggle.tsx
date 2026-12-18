import type { Update } from '@/types/tracker'

/** Shared Show/Hide amounts pill; flips `hideTotals`, which every page reads. */
export function HideAmountsToggle({ hide, update }: { hide: boolean; update: Update }) {
  return (
    <button
      className="pill"
      aria-pressed={hide}
      onClick={() =>
        update((d) => {
          d.hideTotals = !d.hideTotals
        })
      }
    >
      {hide ? 'Show amounts' : 'Hide amounts'}
    </button>
  )
}
