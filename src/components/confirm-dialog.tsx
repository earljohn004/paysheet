import { useEffect, useRef } from 'react'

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
      className="confirm"
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault()
        props.onCancel()
      }}
    >
      <h2 id="confirm-title">{props.title}</h2>
      <p className="muted">{props.body}</p>
      <div className="confirm-actions">
        <button className="ghost-btn" onClick={props.onCancel}>
          Not now
        </button>
        <button className="primary-btn" ref={ok} onClick={props.onConfirm}>
          {props.confirm}
        </button>
      </div>
    </dialog>
  )
}
