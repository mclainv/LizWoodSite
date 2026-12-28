import { createFileRoute } from '@tanstack/react-router'
import { BoardPage } from '../board/BoardPage'
import { pageHead } from '../content/head'
import { home, loadBoard } from '../content/site'

export const Route = createFileRoute('/')({
  loader: () => loadBoard('/'),
  head: () => pageHead({ ...home, path: '/' }),
  component: HomeBoard,
})

function HomeBoard() {
  return <BoardPage title={home.title} board={Route.useLoaderData()} />
}
