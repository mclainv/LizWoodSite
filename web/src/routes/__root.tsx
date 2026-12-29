/// <reference types="vite/client" />
import type { ReactNode } from 'react'
import { HeadContent, Link, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { ExploreSign, Menu } from '../menu/Menu'
import { Unpinned } from '../unpinned/Unpinned'
import styles from './root.module.css'

export const Route = createRootRoute({
  head: () => ({
    meta: [{ charSet: 'utf-8' }, { name: 'viewport', content: 'width=device-width, initial-scale=1' }],
  }),
  component: () => (
    <RootDocument>
      <Outlet />
      <Menu />
      <Unpinned />
    </RootDocument>
  ),
  notFoundComponent: () => (
    <main className={`${styles.page} ${styles.lost}`}>
      <ExploreSign />
      <h1>Not found</h1>
      <p>
        Nothing is pinned here. <Link to="/">Back to the home Board</Link>
      </p>
    </main>
  ),
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className={styles.body}>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
