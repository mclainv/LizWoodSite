import { createFileRoute, notFound } from '@tanstack/react-router'
import { BoardPage } from '../../board/BoardPage'
import { pageHead } from '../../content/head'
import { findCategory, loadBoard } from '../../content/site'

export const Route = createFileRoute('/$category/')({
  loader: async ({ params }) => {
    const category = findCategory(params.category)
    if (!category) throw notFound()
    return { category, board: await loadBoard(`/${category.slug}`) }
  },
  head: ({ loaderData }) =>
    loaderData ? pageHead({ ...loaderData.category, path: `/${loaderData.category.slug}` }) : {},
  component: CategoryBoard,
})

function CategoryBoard() {
  const { category, board } = Route.useLoaderData()
  return <BoardPage title={category.title} board={board} />
}
