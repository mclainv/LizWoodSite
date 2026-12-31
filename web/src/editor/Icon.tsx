import styles from './editor.module.css'

const PATHS = {
  menu: 'M4 5h16v14H4zM9.5 5v14',
  undo: 'M9 4 4 9l5 5M4 9h10a6 6 0 0 1 0 12',
  redo: 'm15 4 5 5-5 5M20 9H10a6 6 0 0 0 0 12',
  phone: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
  send: 'M12 19V5M6 11l6-6 6 6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  layers: 'm12 3 9 5-9 5-9-5zM3 13l9 5 9-5',
  forward: 'M4 4h11v11H4zM19 9v10H9',
  backward: 'M9 9h11v11H9zM15 5H4v11',
  pin: 'M9 3h6l-1 6 4 4H6l4-4zM12 13v8',
  link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
  words: 'M4 6h16M4 12h16M4 18h9',
  remove: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  down: 'm6 9 6 6 6-6',
  left: 'm14 6-6 6 6 6',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  boards: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  picture: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  turn: 'M20 11a8 8 0 1 0-2 6M20 5v6h-6',
}
export type IconName = keyof typeof PATHS

export const Icon = ({ name }: { name: IconName }) => (
  <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
)
