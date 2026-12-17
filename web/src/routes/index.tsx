import { Link, createFileRoute } from '@tanstack/react-router'
import { categories, home } from '../content/site'
import { mediaUrl, pageHead } from '../content/head'
import styles from './root.module.css'

export const Route = createFileRoute('/')({
  head: () => pageHead({ ...home, path: '/' }),
  component: HomeBoard,
})

function HomeBoard() {
  return (
    <main className={styles.page}>
      <h1>{home.title}</h1>
      <p>Scaffold of the home Board.</p>
      <ul>
        {categories.map((c) => (
          <li key={c.slug}>
            <Link to="/$category" params={{ category: c.slug }}>
              {c.title}
            </Link>
          </li>
        ))}
      </ul>
      <img className={styles.preview} src={mediaUrl(home.image)} alt="" width={400} />
    </main>
  )
}
