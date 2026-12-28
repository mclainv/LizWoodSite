import { useState, type FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { saveDraftAsCopy } from '../server/draft'
import styles from './root.module.css'

export const Route = createFileRoute('/edit')({
  head: () => ({ meta: [{ title: 'Editor · Liz Wood' }, { name: 'robots', content: 'noindex' }] }),
  component: Editor,
})

type Result = Awaited<ReturnType<typeof saveDraftAsCopy>>

function Editor() {
  const save = useServerFn(saveDraftAsCopy)
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<Result>()
  const [error, setError] = useState<string>()

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(undefined)
    try {
      setResult(await save())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setPending(false)
    }
  }

  return (
    <main className={styles.page}>
      <h1>Editor</h1>
      <p>Save the whole Draft as a published copy. Visitors see it once the site is next rebuilt.</p>
      <form onSubmit={onSubmit}>
        <button type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save a copy'}
        </button>{' '}
        {error && <span role="alert">{error}</span>}
      </form>
      {result && (
        <p>
          Signed in as {result.email}. Saved copy {result.number}.
        </p>
      )}
    </main>
  )
}
