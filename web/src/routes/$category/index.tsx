import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { findCategory } from '../../content/site'
import { pageHead } from '../../content/head'
import styles from '../root.module.css'

export const Route = createFileRoute('/$category/')({
  loader: ({ params }) => {
    const category = findCategory(params.category)
    if (!category) throw notFound()
    return category
  },
  head: ({ loaderData }) =>
    loaderData ? pageHead({ ...loaderData, path: `/${loaderData.slug}` }) : {},
  component: CategoryBoard,
})

function CategoryBoard() {
  const category = Route.useLoaderData()
  return (
    <main className={styles.page}>
      <h1>{category.title}</h1>
      <p>Scaffold of the {category.title} Board.</p>
      <ul>
        {category.projects.map((p) => (
          <li key={p.slug}>
            <Link to="/$category/$project" params={{ category: category.slug, project: p.slug }}>
              {p.title}
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/">Home</Link>
    </main>
  )
}
