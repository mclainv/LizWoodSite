import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import styles from './editor.module.css'

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    // The control is `children`.
    // oxlint-disable-next-line jsx-a11y/label-has-associated-control
    <label className={styles.field}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

/** Words that save themselves: after a pause, and when the box is left, whatever way that happens. */
export function Typed({ label, hint, value, onSave, rows, needed = false, autoFocus = false, ...rest }: {
  label: string
  hint?: string
  value: string
  onSave: (words: string) => void
  /** Lines, for more than a line. */
  rows?: number
  /** Left empty, it goes back to what it was. */
  needed?: boolean
  autoFocus?: boolean
  maxLength: number
  placeholder?: string
}) {
  const [typed, setTyped] = useState<string>()
  // Undone while the cursor is still here: an iPhone's buttons leave it in the box.
  const [known, setKnown] = useState(value)
  if (known !== value) {
    setKnown(value)
    if (typed?.trim() !== value) setTyped(undefined)
  }
  function keep() {
    if (typed === undefined || (needed && !typed.trim())) return
    onSave(typed.trim())
  }
  const save = useEffectEvent(keep)
  useEffect(() => {
    if (typed === undefined) return
    const timer = setTimeout(() => save(), 800)
    return () => clearTimeout(timer)
  }, [typed])
  // A press elsewhere may take the box away before it can say that it lost the cursor.
  useEffect(() => () => save(), [])

  const box = {
    ...rest,
    autoFocus,
    value: typed ?? value,
    onChange: (event: { target: { value: string } }) => setTyped(event.target.value),
    onBlur: () => {
      keep()
      setTyped(undefined)
    },
  }
  return (
    <Field label={label} hint={hint}>
      {rows ? <textarea rows={rows} {...box} /> : <input type="text" autoComplete="off" {...box} />}
    </Field>
  )
}
