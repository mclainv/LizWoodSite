import { freeAddress } from './address.ts'
import { changeDraft, type Refused } from './change-draft.ts'
import type { RunBatch } from './database.ts'
import { onSite } from './save-copy.ts'

// Making a Project and moving it to another Category. Both give it an address,
// so neither goes with the other edits (save-edits.ts).

type Where = { categories: { slug: string }[]; live: number | null }
export type Addressed = { slug: string; version: number }

function checkCategory(category: string, { categories }: Where) {
  if (!categories.some(({ slug }) => slug === category)) throw new Error(`There is no Category ${category}.`)
}

/** Makes an Unfinished Project. Asking for the same one again makes no second. */
export async function createProject(
  run: RunBatch,
  { id, category, name }: { id: string; category: string; name: string },
  where: Where,
): Promise<Addressed> {
  checkCategory(category, where)
  const free = await freeAddress(run, category, name, where.live, id)
  const { version, rows } = await changeDraft(run, [
    {
      sql: 'INSERT INTO project (id, category, slug, name) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (id) DO NOTHING',
      params: [id, category, free, name],
    },
    { sql: 'SELECT slug FROM project WHERE id = ?1', params: [id] },
  ])
  return { slug: String(rows[1]?.[0]?.slug), version }
}

/** The address the Project ?1 has on the site (?2 is the live copy) in the Category ?3. */
const ADDRESS_THERE = `SELECT json_extract(shown.value, '$.slug') AS slug FROM ${onSite('project', 2)}
  AND json_extract(shown.value, '$.id') = ?1 AND json_extract(shown.value, '$.category') = ?3`

/**
 * Moves a Project to another Category, where it keeps the end of its address if
 * that is free. An address visitors may know forwards to the new one. Moving it
 * back gives it the address it had.
 */
export async function moveProject(
  run: RunBatch,
  { id, category }: { id: string; category: string },
  where: Where,
): Promise<Addressed | Refused> {
  checkCategory(category, where)
  const [[now] = [], [there] = []] = await run([
    { sql: 'SELECT category, slug FROM project WHERE id = ?1', params: [id] },
    { sql: ADDRESS_THERE, params: [id, where.live, category] },
  ])
  if (!now) return { refused: 'That Project has been removed.' }
  const slug =
    now.category === category
      ? String(now.slug)
      : there
        ? String(there.slug)
        : await freeAddress(run, category, String(now.slug), where.live, id)

  const { version } = await changeDraft(run, [
    {
      sql: `INSERT INTO forward (category, slug, project_id) SELECT category, slug, id FROM project
        WHERE id = ?1 AND slug IN (SELECT json_extract(shown.value, '$.slug') FROM ${onSite('project', 2)}
          AND json_extract(shown.value, '$.id') = project.id AND json_extract(shown.value, '$.category') = project.category)
        ON CONFLICT (category, slug) DO UPDATE SET project_id = excluded.project_id`,
      params: [id, where.live],
    },
    { sql: 'UPDATE project SET category = ?2, slug = ?3 WHERE id = ?1', params: [id, category, slug] },
    // Where it is now needs none.
    { sql: 'DELETE FROM forward WHERE category = ?1 AND slug = ?2', params: [category, slug] },
  ])
  return { slug, version }
}
