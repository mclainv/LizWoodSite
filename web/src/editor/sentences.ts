import type { ArrangementName } from '../content/board.ts'
import { KINDS, nameOf } from './desk.ts'
import type { FirstPick, Place } from './places.ts'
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

/** One thing to know, and where to see it. */
export type Line = { title: string; text: string; to: Place; pick?: FirstPick }

const VIEWS: Record<ArrangementName, string> = { desktop: 'computer view', phone: 'phone view' }

export const listed = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`

export function sentences({ boards, projects, warnings, problems }: Changes, categories: { slug: string; title: string }[]) {
  const titles = new Map([['home', 'Home'], ['about', 'About'], ...categories.map((c) => [c.slug, c.title] as const)])
  const title = (board: string) => titles.get(board) ?? board

  const boardLine = ({ board, moved, changed, added, removed }: BoardChange): Line => {
    const counts = [
      moved.count > 0 && `${moved.count} moved${moved.on === 'both' ? '' : ` in the ${VIEWS[moved.on]}`}`,
      changed > 0 && `${changed} changed`,
      added > 0 && `${added} added`,
      removed > 0 && `${removed} removed`,
    ]
    return { title: `${title(board)} Board`, text: counts.filter(Boolean).join(', '), to: { board } }
  }
  const projectLine = (change: ProjectChange): Line => ({
    title: change.name,
    text: ['Project', ...change.what.map((what) => PROJECT[what](change))].join(', '),
    to: change.what.includes('removed') ? { page: 'removed' } : { project: change.id },
  })

  const waiting = ({ board, arrangement, pieces }: Changes['warnings']['waiting'][number]): Line => {
    const where = `placed in the ${VIEWS[arrangement]} of ${title(board)}`
    const until = `Until you move ${pieces.length === 1 ? 'it' : 'them'}${arrangement === 'desktop' ? ' on a computer' : ''}`
    return {
      ...(pieces.length === 1
        ? { title: `Not ${where}`, text: `${nameOf(pieces[0]!)}. ${until}, visitors see it where the site put it.` }
        : { title: `${pieces.length} not ${where}`, text: `${until}, visitors see them where the site put them.` }),
      to: { board },
      pick: { board, id: pieces[0]!.id, in: arrangement },
    }
  }
  const noText = (missing: Changes['warnings']['noText'][number]): Line => {
    const [count, where, to]: [number, string, Place] =
      'board' in missing
        ? [missing.pieces.length, `on ${title(missing.board)}`, { board: missing.board }]
        : [missing.count, `in the Gallery of ${missing.name}`, { project: missing.project }]
    const which = 'board' in missing && count === 1 ? `${KINDS[missing.pieces[0]!.kind]} ${where}` : `${where[0]!.toUpperCase()}${where.slice(1)}`
    return {
      title: count === 1 ? 'No description' : `${count} without a description`,
      text: `${which}. Screen readers will skip ${count === 1 ? 'it' : 'them'}.`,
      to,
      ...('board' in missing && { pick: { board: missing.board, id: missing.pieces[0]!.id, in: 'desktop', tool: 'words' } }),
    }
  }

  return {
    changes: [...boards.map(boardLine), ...projects.map(projectLine)],
    /** Unfinished Projects. */
    staying: warnings.unfinished.map(
      ({ id, name, lacks }): Line => ({
        title: name,
        text: `Still needs ${listed(lacks.map((lack) => LACKS[lack]))}`,
        to: { project: id },
      }),
    ),
    /** Worth a look before publishing, though nothing has to be done about it. */
    look: [...warnings.waiting.map(waiting), ...warnings.noText.map(noText)],
    problems: problems.map(({ who, what }) => {
      const name = 'project' in who ? who.project : `“${who.alt || who.piece}” on ${title(who.board)}`
      return `${name} ${PROBLEMS[what]}.`
    }),
  }
}
