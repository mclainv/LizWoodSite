import { useState, type FormEvent } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { writeAndReadBack } from '../server/scaffold-check'
import styles from './root.module.css'

export const Route = createFileRoute('/edit')({
  head: () => ({ meta: [{ title: 'Editor · Liz Wood' }, { name: 'robots', content: 'noindex' }] }),
  component: Editor,
})

type Result = Awaited<ReturnType<typeof writeAndReadBack>>

function Editor() {
  const check = useServerFn(writeAndReadBack)
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<Result>()
  const [error, setError] = useState<string>()

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(undefined)
    try {
      setResult(await check())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setPending(false)
    }
  }

  return (
    <main className={styles.page}>
      <h1>Editor</h1>
      <p>Scaffold check: write one row to this deployment&apos;s database and read the count back.</p>
      <form onSubmit={onSubmit}>
        <button type="submit" disabled={pending}>
          {pending ? 'Writing…' : 'Write and read back'}
        </button>{' '}
        {error && <span role="alert">{error}</span>}
      </form>
      {result && (
        <p>
          Signed in as {result.email}. Wrote a row at {result.writtenAt}; the table now holds{' '}
          {result.rows} rows.
        </p>
      )}
    </main>
  )
}
