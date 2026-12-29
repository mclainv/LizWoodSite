// "Unpinned": the way one public page replaces another. Mounted once, above the
// pages, which know nothing of it.
import { useEffect, useRef } from 'react'
import { useRouter } from '@tanstack/react-router'
import { unpinPages } from './unpinPages.ts'
import styles from './unpinned.module.css'

export function Unpinned() {
  const router = useRouter()
  const layer = useRef<HTMLDivElement>(null)
  useEffect(() => unpinPages(router, layer.current!), [router])
  return <div ref={layer} className={styles.layer} data-unpinned aria-hidden="true" inert />
}
