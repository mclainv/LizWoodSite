import { createFileRoute, notFound } from '@tanstack/react-router'
import { BoardPage } from '../../board/BoardPage'
import { pageHead } from '../../content/head'
import { findCategory } from '../../content/site'

export const Route = createFileRoute('/$category/')({
  loader: async ({ params, context: { source } }) => {
    const category = findCategory(source, params.category)
    if (!category) throw notFound()
    return { category, board: await source.loadBoard(`/${category.slug}`) }
  },
  head: ({ loaderData }) =>
    loaderData ? pageHead({ ...loaderData.category, path: `/${loaderData.category.slug}` }) : {},
  component: CategoryBoard,
})

function CategoryBoard() {
  const { category, board } = Route.useLoaderData()
  return <BoardPage title={category.title} board={board} />
}
