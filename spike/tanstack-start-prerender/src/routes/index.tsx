import { createFileRoute, Link } from '@tanstack/react-router'
import { categories, getHome, metaTags } from '../data/site'

export const Route = createFileRoute('/')({
  loader: () => getHome(),
  head: ({ loaderData }) => ({ meta: loaderData ? metaTags(loaderData) : [] }),
  component: Home,
})

function Home() {
  const m = Route.useLoaderData()
  return (
    <main>
      <h1>HOME BOARD: {m.title}</h1>
      <ul>
        {categories.map((c) => (
          <li key={c}>
            <Link to="/$category" params={{ category: c }}>{c}</Link>
          </li>
        ))}
      </ul>
      <Link to="/edit">editor</Link>
    </main>
  )
}
