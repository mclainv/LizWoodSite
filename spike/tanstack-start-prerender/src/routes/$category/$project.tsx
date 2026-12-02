import { createFileRoute } from '@tanstack/react-router'
import { getProject, metaTags } from '../../data/site'

export const Route = createFileRoute('/$category/$project')({
  loader: ({ params }) => getProject(params.category, params.project),
  head: ({ loaderData }) => ({ meta: loaderData ? metaTags(loaderData) : [] }),
  component: ProjectPage,
})

function ProjectPage() {
  const { category, project } = Route.useParams()
  const m = Route.useLoaderData()
  return (
    <main>
      <h1>PROJECT PAGE: {category}/{project}</h1>
      <p>{m.description}</p>
    </main>
  )
}
