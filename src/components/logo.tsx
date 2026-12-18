import styles from './logo.module.css'

/** The Paysheet mark, or the horizontal lockup with the wordmark; decorative unless `label` is given. */
export function Logo({ size = 72, label, lockup }: { size?: number; label?: string; lockup?: boolean }) {
  return (
    <img
      className={styles.logo}
      src={`${import.meta.env.BASE_URL}${lockup ? 'lockup-horizontal' : 'symbol'}.svg`}
      height={size}
      alt={label ?? ''}
    />
  )
}
