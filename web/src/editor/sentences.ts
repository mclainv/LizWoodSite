import type { BoardChange, Changes, Lack, Problem, ProjectChange } from './what-changed.ts'

// The words for what-changed.ts's data, in the glossary's terms (GLOSSARY.md).

const PROJECT: Record<ProjectChange['what'][number], (change: ProjectChange) => string> = {
  new: () => 'new',
  removed: () => 'removed',
  renamed: ({ was }) => `renamed from ${was}`,
  address: ({ address }) => `new address ${address}`,
  title: () => 'title picture changed',
  gallery: () => 'Gallery changed',
  description: () => 'Description changed',
}

export const LACKS: Record<Lack, string> = {
  title: 'a title picture',
  'description picture': 'a Description picture',
  'description words': 'the words of its Description',
  gallery: 'something in its Gallery',
}

const PROBLEMS: Record<Problem['what'], string> = {
  missing: 'is missing from an Arrangement',
  decoration: 'is a Decoration in both Arrangements',
  board: 'is on a Board that does not exist',
  link: 'opens a Board that does not exist',
  video: 'uses a video where only a picture can be',
  category: 'is in a Category that does not exist',
}

const listed = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`

export function sentences({ boards, projects, warnings, problems }: Changes, categories: { slug: string; title: string }[]) {
  const titles = new Map([['home', 'Home'], ['about', 'About'], ...categories.map((c) => [c.slug, c.title] as const)])
  const title = (board: string) => titles.get(board) ?? board

  const boardLine = ({ board, moved, changed, added, removed }: BoardChange) => {
    const where = moved.on === 'both' ? '' : ` on the ${moved.on}`
    const counts = [
      moved.count > 0 && `${moved.count} moved${where}`,
      changed > 0 && `${changed} changed`,
      added > 0 && `${added} added`,
      removed > 0 && `${removed} removed`,
    ]
    return `${title(board)}: ${counts.filter(Boolean).join(', ')}`
  }

  return {
    changes: [
      ...boards.map(boardLine),
      ...projects.map((change) => `Project ${change.name}: ${change.what.map((what) => PROJECT[what](change)).join(', ')}`),
    ],
    warnings: [
      ...warnings.waiting.map((w) => `${title(w.board)}: ${w.count} Waiting on the ${w.arrangement}`),
      ...warnings.unfinished.map(
        (p) => `${p.name} is Unfinished and stays in the Draft. It needs ${listed(p.lacks.map((lack) => LACKS[lack]))}.`,
      ),
      ...warnings.noText.map((missing) => {
        const where = 'board' in missing ? title(missing.board) : `${missing.project}’s Gallery`
        return `${where}: ${missing.count} without text for screen readers`
      }),
    ],
    problems: problems.map(({ who, what }) => {
      const name = 'project' in who ? who.project : `“${who.alt || who.piece}” on ${title(who.board)}`
      return `${name} ${PROBLEMS[what]}.`
    }),
  }
}

const DAY = 24 * 60 * 60 * 1000

/** How long a removal can still be restored. `off_site_at` is as the database writes it: UTC. */
export function keptFor(off_site_at: string | null, now: Date): string {
  if (off_site_at === null) return 'kept until 30 days after it is published'
  const left = Math.ceil((Date.parse(`${off_site_at.replace(' ', 'T')}Z`) + 30 * DAY - now.getTime()) / DAY)
  if (left <= 0) return 'goes today'
  return left === 1 ? '1 day left' : `${left} days left`
}
