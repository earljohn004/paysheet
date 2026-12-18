import { useEffect, useRef } from 'react'
import styles from './confirm-dialog.module.css'

export function ConfirmDialog(props: {
  title: string
  body: string
  confirm: string
  onConfirm: () => void
  onCancel: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const ok = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    ok.current?.focus()
  }, [])
  return (
    <dialog
      ref={ref}
      className={styles.confirm}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault()
        props.onCancel()
      }}
    >
      <h2 id="confirm-title">{props.title}</h2>
      <p className="muted">{props.body}</p>
      <div className={styles.confirmActions}>
        <button className={styles.ghostBtn} onClick={props.onCancel}>
          Not now
        </button>
        <button className="primary-btn" ref={ok} onClick={props.onConfirm}>
          {props.confirm}
        </button>
      </div>
    </dialog>
  )
}
