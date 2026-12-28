import { Link, createFileRoute } from '@tanstack/react-router'
import { about } from '../content/site'
import { mediaPath, pageHead } from '../content/head'
import styles from './root.module.css'

export const Route = createFileRoute('/about')({
  head: () => pageHead({ ...about, path: '/about' }),
  component: AboutBoard,
})

function AboutBoard() {
  return (
    <main className={styles.page}>
      <h1>{about.title}</h1>
      <p>Scaffold of the About Board.</p>
      <img className={styles.preview} src={mediaPath(about.image)} alt="" width={400} />
      <p>
        <Link to="/">Home</Link>
      </p>
    </main>
  )
}
