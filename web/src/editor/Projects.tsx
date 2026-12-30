// Every Project, by Category, and the start of a new one.
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { sized } from '../content/media-path.ts'
import { categories } from './boards.ts'
import { Field } from './fields.tsx'
import { Icon } from './Icon.tsx'
import type { Keeper, Kept } from './keeper.ts'
import { faceOf, newProject, projectsIn, statesOf, wrongName, type State } from './projects.ts'
import { Sheet } from './Sheet.tsx'
import type { Draft } from './what-changed.ts'
import styles from './editor.module.css'

const STATES: Record<State, string> = { unfinished: 'Unfinished', new: 'Not live yet', changed: 'Changed' }

export const Tag = ({ state }: { state: State | undefined }) =>
  state && <small className={styles.tag} data-state={state}>{STATES[state]}</small>

export function ProjectsPage({ keeper, kept: { data } }: { keeper: Keeper; kept: Kept }) {
  const { draft, live } = data
  const [starting, setStarting] = useState(false)
  const states = useMemo(() => statesOf(draft, live?.site ?? null), [draft, live])
  return (
    <>
      <header className={styles.head}>
        <h1>Projects</h1>
        <button type="button" className={`${styles.button} ${styles.main}`} onClick={() => setStarting(true)}>
          <Icon name="plus" />
          New Project
        </button>
      </header>
      {categories.map(({ slug, title, titlePicture }) => (
        <section key={slug} aria-label={title}>
          <h2>
            <img className={styles.lettering} {...titlePicture} alt={title} draggable={false} />
          </h2>
          <ul className={styles.cards}>
            {projectsIn(draft, slug).map((project) => (
              <li key={project.id}>
                <Link to="/edit" search={{ project: project.id }}>
                  <Face draft={draft} project={project} />
                  <b>{project.name}</b>
                  <Tag state={states.get(project.id)} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {starting && <NewProject keeper={keeper} draft={draft} onClose={() => setStarting(false)} />}
    </>
  )
}

function Face({ draft, project }: { draft: Draft; project: Draft['project'][number] }) {
  const face = faceOf(draft, project)
  return <span className={styles.face}>{face && <img {...sized(face, '180px')} loading="lazy" alt="" draggable={false} />}</span>
}

function NewProject({ keeper, draft, onClose }: { keeper: Keeper; draft: Draft; onClose: () => void }) {
  const [name, setName] = useState('')
  const [slug, setSlug] = useState(categories[0]!.slug)
  const [wrong, setWrong] = useState<string>()
  const navigate = useNavigate()

  function start(event: FormEvent) {
    event.preventDefault()
    const category = categories.find((one) => one.slug === slug)!
    const why = wrongName(draft, category, name.trim())
    setWrong(why)
    if (why) return
    const rows = newProject(slug, name.trim())
    keeper.add('project', rows)
    void navigate({ to: '/edit', search: { project: rows.project![0]!.id } })
  }

  return (
    <Sheet title="New Project" onClose={onClose}>
      <form onSubmit={start}>
        <Field label="Name">
          <input
            data-first
            type="text"
            autoComplete="off"
            maxLength={200}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              setWrong(undefined)
            }}
          />
        </Field>
        <Field label="Which Board is it part of?">
          <select value={slug} onChange={(event) => setSlug(event.target.value)}>
            {categories.map((one) => (
              <option key={one.slug} value={one.slug}>{one.title}</option>
            ))}
          </select>
        </Field>
        <p className={styles.hint}>Visitors won’t see it until it is finished and you publish.</p>
        <button type="submit" className={`${styles.button} ${styles.main}`}>Start the Project</button>
        {wrong && <p className={styles.refused} role="alert">{wrong}</p>}
      </form>
    </Sheet>
  )
}
