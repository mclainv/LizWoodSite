// So that a Project's main picture is there when its page opens, a Board fetches
// it as soon as an Item that opens the Project comes into view.
import { useEffect, type RefObject } from 'react'
import { useRouter } from '@tanstack/react-router'
import type { Board } from '../content/board.ts'
import { sized } from '../content/media-path.ts'
import { findProject, type Source } from '../content/site.ts'

/** How wide the Gallery's column is drawn (project.module.css). */
export const COLUMN = '(max-width: 759px) 100vw, min(920px, 62vw)'

export function useFetchAhead(board: Board, element: RefObject<HTMLElement | null>) {
  const { source } = useRouter().options.context
  useEffect(() => {
    if (savesData()) return
    const inView = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue
        inView.unobserve(target)
        const piece = board.pieces.find(({ id }) => id === (target as HTMLElement).dataset.piece)
        if (piece?.link?.to === 'page') fetchMainPicture(source, piece.link.path).catch(() => {}) // the page fetches it then
      }
    })
    let left = false
    // The Board's own pictures go first.
    void Promise.all([...element.current!.querySelectorAll('img')].map(arrived)).then(() => {
      if (left) return
      for (const item of element.current!.querySelectorAll('[data-kind="item"]')) inView.observe(item)
    })
    return () => {
      left = true
      inView.disconnect()
    }
  }, [board, element, source])
}

async function fetchMainPicture(source: Source, path: string) {
  const [, category, project] = path.split('/')
  if (!category || !project || !findProject(source, category, project)) return
  const [first] = await source.loadGallery(path)
  if (!first || first.kind === 'video') return
  // Asked for as the page asks for it, so that it is the same file.
  const { srcSet, src } = sized(first.picture, COLUMN)
  const image = new Image()
  image.fetchPriority = 'low'
  image.sizes = COLUMN
  image.srcset = srcSet
  image.src = src
}

/** One that is only fetched when it comes near may never be, and is not waited for. */
async function arrived(image: HTMLImageElement) {
  if (image.complete || image.loading === 'lazy') return
  await new Promise((done) => {
    image.addEventListener('load', done, { once: true })
    image.addEventListener('error', done, { once: true })
  })
}

/** The visitor has asked their browser to use little data. Not every browser tells. */
const savesData = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true
