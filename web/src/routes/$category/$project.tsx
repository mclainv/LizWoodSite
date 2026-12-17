import { Link, createFileRoute, notFound } from '@tanstack/react-router'
import { findProject } from '../../content/site'
import { mediaPath, pageHead } from '../../content/head'
import styles from '../root.module.css'

export const Route = createFileRoute('/$category/$project')({
  loader: ({ params }) => {
    const found = findProject(params.category, params.project)
    if (!found) throw notFound()
    return found
  },
  head: ({ loaderData }) =>
    loaderData
      ? pageHead({
          ...loaderData.project,
          path: `/${loaderData.category.slug}/${loaderData.project.slug}`,
        })
      : {},
  component: ProjectPage,
})

function ProjectPage() {
  const { category, project } = Route.useLoaderData()
  return (
    <main className={styles.page}>
      <h1>{project.title}</h1>
      <p>{project.description}</p>
      <img className={styles.preview} src={mediaPath(project.image)} alt={project.title} width={600} />
      <p>
        <Link to="/$category" params={{ category: category.slug }}>
          Back to {category.title}
        </Link>
      </p>
    </main>
  )
}
