import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Editor, load } from '../editor/Editor'
import { messageOf } from '../editor/pages'
import { placeFrom } from '../editor/places'
import type { EditorData } from '../server/editor-data'
import styles from './root.module.css'

export const Route = createFileRoute('/edit')({
  head: () => ({ meta: [{ title: 'Editor · Liz Wood' }, { name: 'robots', content: 'noindex' }] }),
  validateSearch: placeFrom,
  component: Edit,
})

function Edit() {
  const place = Route.useSearch()
  const [data, setData] = useState<EditorData>()
  const [error, setError] = useState<string>()
  // Here and not in a loader, which would also run where the empty page is made.
  useEffect(() => void load().then(setData, (e: unknown) => setError(messageOf(e))), [])

  if (data) return <Editor data={data} place={place} />
  return (
    <main className={styles.page}>
      <h1>Editor</h1>
      {error ? <p role="alert">{error}</p> : <p>Loading…</p>}
    </main>
  )
}
