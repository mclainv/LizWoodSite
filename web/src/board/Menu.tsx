// Today's menu, standing in until the final design (issue #14).
import { Link } from '@tanstack/react-router'
import { about, categories } from '../content/site'
import styles from './menu.module.css'

const ID = 'menu'

export function openMenu() {
  ;(document.getElementById(ID) as HTMLDialogElement).showModal()
}

/**
 * Mounted once, above the pages: a chosen Board may take a while to arrive, and
 * a menu opened again meanwhile must not be taken away with the old one.
 */
export function Menu() {
  return (
    // The press it listens for has its keyboard twins: Enter on a link is a click, and Escape closes.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      id={ID}
      className={styles.menu}
      aria-label="Menu"
      onClick={(event) => {
        // A choice, or a press outside: the sheet fills the dialog, so a press on the dialog itself missed it.
        const target = event.target as Element
        if (target === event.currentTarget || target.closest('a')) event.currentTarget.close()
      }}
    >
      <nav className={styles.sheet}>
        {categories.map(({ slug, title, titlePicture }) => (
          <Link key={slug} to="/$category" params={{ category: slug }} draggable={false}>
            <img {...titlePicture} alt={title} draggable={false} />
          </Link>
        ))}
        <Link to="/about" className={styles.about} draggable={false}>
          <img {...about.titlePicture} alt={about.title} draggable={false} />
        </Link>
      </nav>
    </dialog>
  )
}
