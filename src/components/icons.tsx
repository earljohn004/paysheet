/** Inline stroke icons that take the text colour. Decorative: label the button, not the icon. */
type IconProps = { className?: string }

const svg = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true } as const

export function TrashIcon({ className }: IconProps) {
  return (
    <svg {...svg} className={className} stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
    </svg>
  )
}

export function GripIcon({ className }: IconProps) {
  return (
    <svg {...svg} className={className} fill="currentColor">
      {[9, 15].flatMap((x) => [6, 12, 18].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.6} />))}
    </svg>
  )
}

export function ChevronIcon({ className }: IconProps) {
  return (
    <svg {...svg} className={className} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}
