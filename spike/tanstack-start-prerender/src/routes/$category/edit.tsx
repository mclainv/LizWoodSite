import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/$category/edit')({
  ssr: false,
  component: EditBoard,
  pendingComponent: () => <main>EDITOR LOADING FALLBACK</main>,
})

function EditBoard() {
  const { category } = Route.useParams()
  return <main><h1>EDITOR BOARD: {category} (client rendered)</h1></main>
}
