import { createFileRoute } from '@tanstack/react-router'
import { BoardPage } from '../board/BoardPage'
import { pageHead } from '../content/head'
import { about, loadBoard } from '../content/site'

export const Route = createFileRoute('/about')({
  loader: () => loadBoard('/about'),
  head: () => pageHead({ ...about, path: '/about' }),
  component: AboutBoard,
})

function AboutBoard() {
  return <BoardPage title={about.title} board={Route.useLoaderData()} />
}
