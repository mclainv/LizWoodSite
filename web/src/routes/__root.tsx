/// <reference types="vite/client" />
import type { ReactNode } from 'react'
import { HeadContent, Link, Outlet, Scripts, createRootRouteWithContext, useHydrated } from '@tanstack/react-router'
import { published, type Source } from '../content/site'
import { ExploreSign, Menu } from '../menu/Menu'
import { Unpinned } from '../unpinned/Unpinned'
import styles from './root.module.css'

export const Route = createRootRouteWithContext<{ source: Source }>()({
  head: () => ({
    meta: [{ charSet: 'utf-8' }, { name: 'viewport', content: 'width=device-width, initial-scale=1' }],
    links: [
      { rel: 'icon', href: '/favicon.ico', sizes: '16x16 32x32 48x48' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/site.webmanifest' }, // names Android's icons
    ],
  }),
  component: Root,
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

function Root() {
  const { source } = Route.useRouteContext()
  // The preview starts from the empty page every address without one of its own is
  // given. React takes up the menu in it as it is, with links to the public site,
  // so the preview then gets a new one.
  const isNew = useHydrated() && source !== published
  return (
    <RootDocument>
      <Outlet />
      <Menu key={isNew ? 'new' : 'first'} categories={isNew ? source.categories : published.categories} />
      <Unpinned />
    </RootDocument>
  )
}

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
