import { createFileRoute } from '@tanstack/react-router'

// Editor: client-only. ssr:false => the server never renders the component.
export const Route = createFileRoute('/edit')({
  ssr: false,
  component: () => <main><h1>EDITOR HOME (client rendered)</h1></main>,
  pendingComponent: () => <main>EDITOR LOADING FALLBACK</main>,
})
