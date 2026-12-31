import { createFileRoute } from '@tanstack/react-router'
import { BoardPage } from '../board/BoardPage'
import { pageHead } from '../content/head'
import { home } from '../content/site'

export const Route = createFileRoute('/')({
  loader: ({ context }) => context.source.loadBoard('/'),
  head: () => pageHead({ ...home, path: '/' }),
  component: HomeBoard,
})

function HomeBoard() {
  return <BoardPage title={home.title} board={Route.useLoaderData()} />
}
