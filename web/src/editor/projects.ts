import type { PublishedCopy } from '../content/published-copy.ts'
import type { Uploaded } from '../server/upload.ts'
import type { Edits } from './edits.ts'
import type { Rows } from './rows.ts'
import { lacking, projectChanges, publishable, type Draft } from './what-changed.ts'

// A Project and its Gallery, as the Editor works them. Whatever changes one
// answers with the rows to add or the `Edits` to save.

type Project = Draft['project'][number]
type Entry = Draft['gallery_entry'][number]

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en')

export const projectsIn = (draft: Draft, category: string): Project[] =>
  draft.project.filter((project) => project.category === category).sort(byName)

/** In the order shown. The Description, which is always second, belongs to the Project and is not here. */
export const galleryOf = (draft: Pick<Draft, 'gallery_entry'>, project: string): Entry[] =>
  draft.gallery_entry
    .filter((entry) => entry.project_id === project)
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))

/** The picture to know a Project by, if it has any yet. */
export function faceOf(draft: Pick<Draft, 'gallery_entry' | 'media'>, project: Project): Draft['media'][number] | undefined {
  const files = new Map(draft.media.map((file) => [file.id, file]))
  const inGallery = galleryOf(draft, project.id).map((entry) => files.get(entry.media_id))
  return inGallery.find((file) => file?.kind === 'image') ?? files.get(project.title_media_id ?? '')
}

export type State = 'unfinished' | 'new' | 'changed'

/** How each Project that isn't as visitors see it differs, by id. */
export function statesOf(draft: Draft, live: PublishedCopy | null): Map<string, State> {
  const changes = projectChanges(publishable(draft), live).filter(({ what }) => !what.includes('removed'))
  return new Map([
    ...changes.map(({ id, what }) => [id, what.includes('new') ? 'new' : 'changed'] as const),
    ...draft.project.filter((project) => lacking(project, draft.gallery_entry).length > 0).map(({ id }) => [id, 'unfinished'] as const),
  ])
}

/** An Unfinished Project with nothing but its name. Its address comes from the server. */
export function newProject(category: string, name: string): Rows {
  const nothing = { title_media_id: null, description_media_id: null, description_text: '' }
  return { project: [{ id: crypto.randomUUID(), category, slug: '', name, ...nothing }] }
}

/** Why a new Project can't have this name, or undefined if it can. */
export function wrongName(draft: Draft, category: { slug: string; title: string }, name: string): string | undefined {
  if (!name) return 'Give it a name first.'
  const same = projectsIn(draft, category.slug).find((project) => project.name.toLowerCase() === name.toLowerCase())
  return same && `There is already a Project called ${same.name} in ${category.title}.`
}

/** At the end of the Gallery. */
export function newEntry(draft: Draft, project: string, file: Uploaded['file']): Rows {
  const position = (galleryOf(draft, project).at(-1)?.position ?? 0) + 1
  return { media: [file], gallery_entry: [{ id: crypto.randomUUID(), project_id: project, media_id: file.id, alt: '', position }] }
}

export const inOrder = (ids: string[]): Edits => ({
  change: { gallery_entry: ids.map((id, i) => ({ id, position: i + 1 })) },
})

/** `ids` with one of them at another place, counted among the others. */
export function movedTo(ids: string[], id: string, place: number): string[] {
  const others = ids.filter((other) => other !== id)
  return others.toSpliced(Math.max(0, Math.min(place, others.length)), 0, id)
}
