// The Header and the Credit: on every Board, in one place for each kind of
// Arrangement, and changed only by the developer.
import { useRef, type CSSProperties } from 'react'
import { Link } from '@tanstack/react-router'
import contact from '../assets/contact.webp'
import credit from '../assets/credit.webp'
import explore from '../assets/explore.webp'
import logo from '../assets/logo.webp'
import { Menu } from './Menu.tsx'
import styles from './board.module.css'

/** Top left corner and width, in Board units. */
type Place = { x: number; y: number; width: number }
type Places = { desktop: Place; phone: Place }

const EXPLORE: Places = { desktop: { x: 18, y: 8, width: 125 }, phone: { x: 8, y: 6, width: 74 } }
const LOGO: Places = { desktop: { x: 652, y: 26, width: 196 }, phone: { x: 118, y: 8, width: 154 } }
const CONTACT: Places = { desktop: { x: 1322, y: 1, width: 152 }, phone: { x: 308, y: 6, width: 76 } }

type Stack = { desktop: number; phone: number }

export function Header({ stack, onLogo }: { stack: Stack; onLogo?: () => void }) {
  const menu = useRef<HTMLDialogElement>(null)
  return (
    <header>
      <button type="button" className={styles.fixed} style={at(EXPLORE, stack)} onClick={() => menu.current?.showModal()}>
        <img src={explore} alt="Explore" width={250} height={250} draggable={false} />
      </button>
      <Link
        to="/"
        className={styles.fixed}
        style={at(LOGO, stack)}
        // Not when it opens in another tab.
        onClick={(event) => !(event.ctrlKey || event.metaKey || event.shiftKey) && onLogo?.()}
        draggable={false}
      >
        <img src={logo} alt="Liz Wood" width={400} height={282} draggable={false} />
      </Link>
      <a href="mailto:lizwood224@gmail.com" className={styles.fixed} style={at(CONTACT, stack)} draggable={false}>
        <img src={contact} alt="Let's talk" width={300} height={300} draggable={false} />
      </a>
      <Menu ref={menu} />
    </header>
  )
}

export function Credit({ stack, phoneHeight }: { stack: Stack; phoneHeight: number }) {
  const places: Places = { desktop: { x: 370, y: 816, width: 760 }, phone: { x: 20, y: phoneHeight - 80, width: 350 } }
  return (
    <footer className={styles.fixed} style={at(places, stack)}>
      <img
        src={credit}
        alt="Site designed in collaboration with my friend, McLain Adams"
        width={1520}
        height={57}
        draggable={false}
      />
    </footer>
  )
}

function at({ desktop, phone }: Places, stack: Stack) {
  return {
    '--dx': desktop.x,
    '--dy': desktop.y,
    '--dw': desktop.width,
    '--dz': stack.desktop,
    '--px': phone.x,
    '--py': phone.y,
    '--pw': phone.width,
    '--pz': stack.phone,
  } as CSSProperties
}
