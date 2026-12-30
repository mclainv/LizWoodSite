import type { Refused } from '../server/change-draft.ts'
import type { EditorData } from '../server/editor-data.ts'
import type { Saved } from '../server/save-edits.ts'
import { applyEdits, differing, joinEdits, undoOf } from './apply-edits.ts'
import type { Edits } from './edits.ts'
import type { Draft } from './what-changed.ts'

// Keeps the Draft for the Editor's page. A change shows at once and is one step
// of undo. It is saved behind the page's back: one request at a time, tried
// again until it arrives, with later changes waiting for the next.

export type Server = {
  save: (edits: Edits) => Promise<Saved | Refused>
  remove: (what: { kind: 'piece'; id: string; removal: string }) => Promise<{ version: number } | Refused>
  restore: (removal: string) => Promise<{ version: number } | Refused>
  load: () => Promise<EditorData>
}

export type Kept = {
  /** As last read from the server, but with the Draft as the page shows it. */
  data: EditorData
  saving: 'saved' | 'saving' | 'failing'
  /** How often the server could not be reached, since it last could. */
  tries: number
  /** Why a change could not be kept, until the next change. */
  trouble: string | null
  /** What undo and redo would do, or null when there is nothing. */
  undo: string | null
  redo: string | null
}

export type Keeper = ReturnType<typeof keepDraft>

/** A piece with its places, and the files they show: the server lists only files in use. */
type Rows = Pick<Draft, 'media' | 'piece' | 'placement'>
/** One request to the server. A removal goes by an id made here, so that it can be undone before its answer comes. */
type Job =
  | { do: 'save'; edits: Edits }
  | { do: 'add'; id: string; rows: Rows }
  | { do: 'remove'; id: string; removal: string }
  | { do: 'restore'; id: string; removal: string; rows: Rows }

type Step = { label: string; piece: string } & (
  | { undo: Edits; redo: Edits; joinable: number }
  /** A piece put on or taken off, whole. `adds`: the step put it on, and undoing it is the removal. */
  | { removal: string; rows: Rows; adds: boolean }
)

/** Nudges of one piece this close together are one step, in ms. */
const JOIN_WITHIN = 1000
const FIRST_WAIT = 2000
const LONGEST_WAIT = 30_000

const without = (draft: Draft, id: string): Draft => ({
  ...draft,
  piece: draft.piece.filter((piece) => piece.id !== id),
  placement: draft.placement.filter((place) => place.piece_id !== id),
})

function rowsOf(draft: Draft, id: string): Rows {
  const piece = draft.piece.filter((p) => p.id === id)
  const placement = draft.placement.filter((p) => p.piece_id === id)
  const files = new Set([...piece.flatMap((p) => [p.media_id, p.pin_media_id]), ...placement.map((p) => p.media_id)])
  return { piece, placement, media: draft.media.filter((file) => files.has(file.id)) }
}

function withRows(draft: Draft, { media, piece, placement }: Rows): Draft {
  const known = new Set(draft.media.map(({ id }) => id))
  const files = [...draft.media, ...media.filter(({ id }) => !known.has(id))]
  return applyEdits({ ...draft, media: files }, { add: { piece, placement } })
}

function apply(draft: Draft, job: Job): Draft {
  if (job.do === 'save') return applyEdits(draft, job.edits)
  return job.do === 'remove' ? without(draft, job.id) : withRows(draft, job.rows)
}

/** Whether the Draft is as this job would leave it, whoever did it. Only for a piece that comes or goes. */
const isDone = (draft: Draft, job: Job) =>
  job.do !== 'save' && draft.piece.some((piece) => piece.id === job.id) === (job.do !== 'remove')

export function keepDraft(first: EditorData, server: Server) {
  /** What the server has, as far as is known here. */
  let stored = first
  /** Not yet known to have arrived. The first is on its way while `running`. */
  const jobs: Job[] = []
  let past: Step[] = []
  let future: Step[] = []

  let running = false
  let readAgain = false
  let refusal: { job: Job; why: string } | undefined
  let wake: (() => void) | undefined
  const readers: (() => void)[] = []

  let kept: Kept = { data: first, saving: 'saved', tries: 0, trouble: null, undo: null, redo: null }
  const listeners = new Set<() => void>()

  function show(change: Partial<Omit<Kept, 'saving'>> = {}) {
    const { tries } = { ...kept, ...change }
    const saving = jobs.length === 0 ? 'saved' : tries > 0 ? 'failing' : 'saving'
    kept = { ...kept, ...change, saving, undo: past.at(-1)?.label ?? null, redo: future.at(-1)?.label ?? null }
    for (const listener of listeners) listener()
  }

  function add(job: Job) {
    const last = jobs.at(-1)
    // The first job may be on its way already, and has to stay as it was sent.
    if (job.do === 'save' && last?.do === 'save' && !(running && jobs.length === 1)) last.edits = joinEdits(last.edits, job.edits)
    else jobs.push(job)
    show({ data: { ...kept.data, draft: apply(kept.data.draft, job) }, trouble: null })
    void work()
  }

  const send = (job: Job): Promise<Saved | { version: number } | Refused> => {
    if (job.do === 'save') return server.save(job.edits)
    if (job.do === 'add') return server.save({ add: { piece: job.rows.piece, placement: job.rows.placement } })
    return job.do === 'remove' ? server.remove({ kind: 'piece', id: job.id, removal: job.removal }) : server.restore(job.removal)
  }

  async function read() {
    stored = await server.load()
    readAgain = false
    // What is still to be sent stays on top.
    show({ data: { ...stored, draft: jobs.reduce(apply, stored.draft) } })
    // An answer that got lost: the thing had been done after all.
    if (refusal && !isDone(stored.draft, refusal.job)) show({ trouble: refusal.why })
    refusal = undefined
    for (const done of readers.splice(0)) done()
  }

  async function sendFirst() {
    const job = jobs[0]!
    const answer = await send(job)
    // Not from the site: a page to sign in on, for instance.
    if (!answer || !('version' in answer || 'refused' in answer)) throw new Error('No answer.')
    jobs.shift()
    if ('refused' in answer) {
      refusal = { job, why: answer.refused }
      readAgain = true
      return
    }
    // More than one ahead means that someone else changed something too.
    readAgain ||= answer.version !== stored.version + 1 || ('gone' in answer && answer.gone.length > 0)
    stored = { ...stored, draft: apply(stored.draft, job), version: answer.version }
    show({ data: { ...kept.data, version: answer.version } })
  }

  async function work() {
    if (running) return
    running = true
    while (jobs.length > 0 || readAgain) {
      try {
        if (jobs.length > 0) await sendFirst()
        // Last, so that it is read once however much was waiting.
        else await read()
        if (kept.tries > 0) show({ tries: 0 })
      } catch {
        const tries = kept.tries + 1
        show({ tries })
        await new Promise<void>((resolve) => {
          wake = resolve
          setTimeout(resolve, Math.min(FIRST_WAIT * 2 ** (tries - 1), LONGEST_WAIT))
        })
      }
    }
    running = false
  }

  /** Does a step again, or takes it back. Answers with the step as it is now. */
  function run(step: Step, forwards: boolean): Step {
    if ('undo' in step) {
      add({ do: 'save', edits: forwards ? step.redo : step.undo })
      return { ...step, joinable: 0 }
    }
    const { piece: id, removal } = step
    const takesOff = forwards !== step.adds
    const rows = takesOff ? rowsOf(kept.data.draft, id) : step.rows
    add(takesOff ? { do: 'remove', id, removal } : { do: 'restore', id, removal, rows })
    return { ...step, rows }
  }

  return {
    getSnapshot: () => kept,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },

    /** One step of undo. `label` says what it was, for "Undo: …", and `piece` whose it was. */
    change(label: string, piece: string, edits: Edits, { join = false } = {}) {
      const { draft } = kept.data
      const redo = differing(draft, edits)
      if (!redo) return
      const undo = undoOf(draft, redo)
      const last = past.at(-1)
      const joins = join && last && 'undo' in last && last.label === label && last.piece === piece && last.joinable > Date.now()
      const step = joins ? { undo: joinEdits(undo, last.undo), redo: joinEdits(last.redo, redo) } : { undo, redo }
      past = [...(joins ? past.slice(0, -1) : past), { label, piece, ...step, joinable: join ? Date.now() + JOIN_WITHIN : 0 }]
      future = []
      add({ do: 'save', edits: redo })
    },

    /** Puts a new piece on its Board, with its places and the files it shows, which are in the bucket already. */
    add(rows: Rows) {
      const { id } = rows.piece[0]!
      past = [...past, { label: 'add', piece: id, removal: crypto.randomUUID(), rows, adds: true }]
      future = []
      add({ do: 'add', id, rows })
    },

    remove(id: string) {
      past = [...past, run({ label: 'remove', piece: id, removal: crypto.randomUUID(), adds: false, rows: { media: [], piece: [], placement: [] } }, true)]
      future = []
      show()
    },

    /** Answers with the piece it was about. */
    undo(): string | undefined {
      const step = past.at(-1)
      if (!step) return undefined
      past = past.slice(0, -1)
      future = [...future, run(step, false)]
      show()
      return step.piece
    },

    redo(): string | undefined {
      const step = future.at(-1)
      if (!step) return undefined
      future = future.slice(0, -1)
      past = [...past, run(step, true)]
      show()
      return step.piece
    },

    /** Reads the Draft again, once all is saved. `forget` clears undo, for when the Draft went back to the live site. */
    reread({ forget = false } = {}): Promise<void> {
      if (forget) [past, future] = [[], []]
      const done = new Promise<void>((resolve) => void readers.push(resolve))
      readAgain = true
      void work()
      return done
    },

    /** Without waiting for the next try. */
    tryNow: () => wake?.(),
  }
}
