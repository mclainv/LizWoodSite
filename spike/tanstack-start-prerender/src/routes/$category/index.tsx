import { createFileRoute, Link } from '@tanstack/react-router'
import { getCategory, metaTags } from '../../data/site'

export const Route = createFileRoute('/$category/')({
  loader: ({ params }) => getCategory(params.category),
  head: ({ loaderData }) => ({ meta: loaderData ? metaTags(loaderData.meta) : [] }),
  component: CategoryBoard,
})

function CategoryBoard() {
  const { category } = Route.useParams()
  const { meta, projects } = Route.useLoaderData()
  return (
    <main>
      <h1>CATEGORY BOARD: {category} ({meta.title})</h1>
      <ul>
        {projects.map((p) => (
          <li key={p}>
            <Link to="/$category/$project" params={{ category, project: p }}>{p}</Link>
          </li>
        ))}
      </ul>
      <Link to="/$category/edit" params={{ category }}>edit this board</Link>
    </main>
  )
}
