import styles from './logo.module.css'

/** The Paysheet mark; decorative unless `label` is given. */
export function Logo({ size = 72, label }: { size?: number; label?: string }) {
  return (
    <img
      className={styles.logo}
      src={`${import.meta.env.BASE_URL}symbol.svg`}
      width={size}
      height={size}
      alt={label ?? ''}
    />
  )
}
