// The paper menu, on every public page: a torn sheet whose edge peeks in from
// the left, with the logo, each Category folding out its Projects, and About.
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { Link, useHydrated, useRouterState } from '@tanstack/react-router'
import arrow from '../assets/arrow.webp'
import explore from '../assets/explore.webp'
import logo from '../assets/logo.webp'
import { sized } from '../content/media-path.ts'
import { about, type Category } from '../content/site.ts'
import { holdStill } from '../holdStill.ts'
import { markMore } from './markMore.ts'
import styles from './menu.module.css'

const ID = 'menu'
/** A Category's link is ringed on its Board only, not on its Projects' pages. */
const EXACT = { exact: true }

export function openMenu() {
  const menu = document.getElementById(ID) as HTMLDialogElement
  // The Projects' lettering waits for the first opening, and then all of it comes, folded away or not.
  for (const picture of menu.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')) picture.loading = 'eager'
  menu.showModal()
  // Where you are may be further down the list than it reaches.
  menu.querySelector('[data-scroller] [aria-current="page"]')?.scrollIntoView({ block: 'nearest' })
}

/** The explore sign, which opens the menu. Without a class of its own it sits in the corner of the window. */
export function ExploreSign({ className = styles.corner, style }: { className?: string; style?: CSSProperties }) {
  return (
    <button type="button" className={className} style={style} onClick={openMenu}>
      <img src={explore} alt="Explore" width={250} height={250} draggable={false} />
    </button>
  )
}

/**
 * Mounted once, above the pages: a chosen Board may take a while to arrive, and
 * a menu opened again meanwhile must not be taken away with the old one.
 */
export function Menu({ categories }: { categories: Category[] }) {
  const path = useRouterState({ select: (state) => state.location.pathname })
  const dialog = useRef<HTMLDialogElement>(null)
  /** The fold arrows pressed. Every page starts with its own Category open and the rest folded. */
  const [folds, setFolds] = useState({ path, pressed: new Set<string>() })
  if (folds.path !== path) setFolds({ path, pressed: new Set() })

  // The Editor has no menu. But it is drawn over the empty page every other address is
  // given, menu included, and React takes away only what it has first taken up.
  const hydrated = useHydrated()
  const editor = hydrated && (path === '/edit' || path.startsWith('/edit/'))
  useEffect(() => (editor ? undefined : holdStill(dialog.current!)), [editor])
  if (editor) return null

  function fold(slug: string) {
    const pressed = new Set(folds.pressed)
    if (!pressed.delete(slug)) pressed.add(slug)
    setFolds({ path, pressed })
  }

  /** A choice, a press outside or the close button. */
  function pressed(event: MouseEvent<HTMLDialogElement>) {
    // The sheet fills the dialog, so a press on the dialog itself missed it.
    const target = event.target as Element
    if (target === event.currentTarget || target.closest('a, [data-close]')) event.currentTarget.close()
  }

  return (
    <>
      {/* A pointer's shortcut. The explore sign is the control that is read out and reached by keyboard. */}
      <button
        type="button"
        className={`${styles.paper} ${styles.edge}`}
        aria-hidden="true"
        tabIndex={-1}
        data-menu-edge
        // So that closing the menu does not give the focus to something no one can see.
        onMouseDown={(event) => event.preventDefault()}
        onClick={openMenu}
      />
      {/* The press it listens for has its keyboard twins: Enter on a link is a click, and Escape closes. */}
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */}
      <dialog ref={dialog} id={ID} className={`${styles.paper} ${styles.menu}`} aria-label="Menu" onClick={pressed}>
        <button type="button" className={styles.close} aria-label="Close" data-close>
          ×
        </button>
        <nav className={styles.contents}>
          <div className={styles.scroller} data-scroller ref={markMore}>
            <Link to="/" className={styles.logo} activeOptions={EXACT} draggable={false}>
              <img src={logo} alt="Liz Wood" width={400} height={282} draggable={false} />
            </Link>
            {categories.map((category) => {
              const here = path === `/${category.slug}` || path.startsWith(`/${category.slug}/`)
              return (
                <Fold
                  key={category.slug}
                  category={category}
                  open={here !== folds.pressed.has(category.slug)}
                  onFold={() => fold(category.slug)}
                />
              )
            })}
          </div>
          {/* Below the list and not in it, so that it is in sight however much is unfolded. */}
          <Link to="/about" className={styles.about} activeOptions={EXACT} draggable={false}>
            <img {...about.titlePicture} alt={about.title} draggable={false} />
          </Link>
        </nav>
      </dialog>
    </>
  )
}

/** One Category, with its Projects folded under it. */
function Fold({ category, open, onFold }: { category: Category; open: boolean; onFold: () => void }) {
  const { slug, title, menuPicture, projects } = category
  const list = `menu-${slug}`
  return (
    <div className={styles.category}>
      <div className={styles.row}>
        <Link to="/$category" params={{ category: slug }} className={styles.title} activeOptions={EXACT} draggable={false}>
          <img {...menuPicture} alt={title} draggable={false} />
        </Link>
        <button
          type="button"
          className={styles.fold}
          aria-label={`Projects in ${title}`}
          aria-expanded={open}
          aria-controls={list}
          onClick={onFold}
        >
          <img src={arrow} alt="" width={66} height={179} draggable={false} />
        </button>
      </div>
      <div id={list} className={styles.projects} data-projects data-open={open || undefined}>
        <ul>
          {projects.map((project) => (
            <li key={project.slug}>
              <Link
                to="/$category/$project"
                params={{ category: slug, project: project.slug }}
                className={styles.project}
                activeOptions={EXACT}
                draggable={false}
              >
                {project.titlePicture ? (
                  // How to load it, before the address, which starts the loading.
                  <img
                    loading="lazy"
                    {...sized(project.titlePicture, 'min(230px, 54vw)')}
                    alt={project.title}
                    draggable={false}
                  />
                ) : (
                  project.title
                )}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
