import { createFileRoute, notFound } from '@tanstack/react-router'
import { findProject } from '../../content/site'
import { pageHead } from '../../content/head'
import { ProjectPage } from '../../project/ProjectPage'

export const Route = createFileRoute('/$category/$project')({
  loader: async ({ params, context: { source } }) => {
    const found = findProject(source, params.category, params.project)
    if (!found) throw notFound()
    return { ...found, gallery: await source.loadGallery(`/${found.category.slug}/${found.project.slug}`) }
  },
  head: ({ loaderData }) =>
    loaderData
      ? pageHead({
          ...loaderData.project,
          path: `/${loaderData.category.slug}/${loaderData.project.slug}`,
        })
      : {},
  component: Project,
})

function Project() {
  const { category, project, gallery } = Route.useLoaderData()
  // A page of its own: nothing opened or played on the Project before comes along.
  return <ProjectPage key={`${category.slug}/${project.slug}`} category={category} project={project} gallery={gallery} />
}
