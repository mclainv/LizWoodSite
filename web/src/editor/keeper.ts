import type { Refused } from '../server/change-draft.ts'
import type { EditorData } from '../server/editor-data.ts'
import type { Addressed } from '../server/project.ts'
import type { Removable, Removal } from '../server/removal.ts'
import type { Saved } from '../server/save-edits.ts'
import { applyEdits, differing, joinEdits, undoOf } from './apply-edits.ts'
import type { Edits } from './edits.ts'
import { filesOf, rowsOf, withRows, without, type Rows, type Thing } from './rows.ts'
import type { Draft } from './what-changed.ts'

// Keeps the Draft for the Editor's page. A change shows at once and is one step
// of undo. It is saved behind the page's back: one request at a time, tried
// again until it arrives, with later changes waiting for the next.

export type Server = {
  save: (edits: Edits) => Promise<Saved | Refused>
  remove: (what: { kind: Removable; id: string; removal: string }) => Promise<{ version: number } | Refused>
  restore: (removal: string) => Promise<{ version: number } | Refused>
  /** Makes a Project, and moves one. The server gives each its address. */
  make: (project: { id: string; category: string; name: string }) => Promise<Addressed | Refused>
  move: (to: { id: string; category: string }) => Promise<Addressed | Refused>
  load: () => Promise<EditorData>
}

export type Kept = {
  /** As last read from the server, but with the Draft and Recently removed as the page shows them. */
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

/** One request to the server. A removal goes by an id made here, so that it can be undone before its answer comes. */
type Job =
  /** `files` are those the edits name, which the Draft may not list yet. */
  | { do: 'save'; edits: Edits; files: Draft['media'] }
  | { do: 'add'; kind: Removable; id: string; rows: Rows }
  | { do: 'remove'; kind: Removable; id: string; removal: string }
  | { do: 'restore'; kind: Removable; id: string; removal: string; rows: Rows }
  /** Of a Project, to another Category. */
  | { do: 'move'; id: string; category: string }

/** `about` is what it was done to. */
type Step = { label: string; about: Thing } & (
  | { undo: Edits; redo: Edits; files: Draft['media']; joinable: number }
  /** Something put on or taken off, whole. `adds`: the step put it on, and undoing it is the removal. */
  | { removal: string; rows: Rows; adds: boolean }
  /** A Project moved between Categories. */
  | { from: string; to: string }
)

/** Nudges of one piece this close together are one step, in ms. */
const JOIN_WITHIN = 1000
const FIRST_WAIT = 2000
const LONGEST_WAIT = 30_000

const withAddress = (draft: Draft, id: string, address: { category?: string; slug?: string }): Draft => ({
  ...draft,
  project: draft.project.map((project) => (project.id === id ? { ...project, ...address } : project)),
})

function apply(draft: Draft, job: Job): Draft {
  if (job.do === 'save') return applyEdits(withRows(draft, { media: job.files }), job.edits)
  if (job.do === 'move') return withAddress(draft, job.id, { category: job.category })
  return job.do === 'remove' ? without(draft, job.kind, job.id) : withRows(draft, job.rows)
}

/** Recently removed after this job. `draft` is as it was before it. */
function listed(removed: Removal[], job: Job, draft: Draft): Removal[] {
  if (job.do === 'restore') return removed.filter(({ id }) => id !== job.removal)
  // Already gone, it is in the list already.
  if (job.do !== 'remove' || isDone(draft, job)) return removed
  return [{ id: job.removal, kind: job.kind, off_site_at: null, rows: rowsOf(draft, job.kind, job.id) }, ...removed]
}

const after = (data: EditorData, job: Job): EditorData => ({
  ...data,
  draft: apply(data.draft, job),
  removed: listed(data.removed, job, data.draft),
})

/** Whether the Draft is as this job would leave it, whoever did it. Not known of edits. */
function isDone(draft: Draft, job: Job): boolean {
  if (job.do === 'save') return false
  if (job.do === 'move') return draft.project.some(({ id, category }) => id === job.id && category === job.category)
  return draft[job.kind].some(({ id }) => id === job.id) === (job.do !== 'remove')
}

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
    if (job.do === 'save' && last?.do === 'save' && !(running && jobs.length === 1)) {
      last.edits = joinEdits(last.edits, job.edits)
      last.files = [...last.files, ...job.files]
    } else jobs.push(job)
    show({ data: after(kept.data, job), trouble: null })
    void work()
  }

  const send = (job: Job): Promise<Saved | Addressed | { version: number } | Refused> => {
    if (job.do === 'save') return server.save(job.edits)
    if (job.do === 'move') return server.move({ id: job.id, category: job.category })
    if (job.do === 'remove') return server.remove({ kind: job.kind, id: job.id, removal: job.removal })
    if (job.do === 'restore') return server.restore(job.removal)
    const { project, piece, placement, gallery_entry } = job.rows
    if (project?.[0]) return server.make({ id: job.id, category: project[0].category, name: project[0].name })
    return server.save({ add: { ...(piece && { piece, placement }), ...(gallery_entry && { gallery_entry }) } })
  }

  async function read() {
    stored = await server.load()
    readAgain = false
    // What is still to be sent stays on top.
    show({ data: jobs.reduce(after, stored) })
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
    // A Project's address is the server's to give: until here it was a guess.
    const settled = (draft: Draft) => ('slug' in answer && 'id' in job ? withAddress(draft, job.id, { slug: answer.slug }) : draft)
    const now = after(stored, job)
    stored = { ...now, draft: settled(now.draft), version: answer.version }
    show({ data: { ...kept.data, draft: settled(kept.data.draft), version: answer.version } })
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
      add({ do: 'save', edits: forwards ? step.redo : step.undo, files: step.files })
      return { ...step, joinable: 0 }
    }
    if ('to' in step) {
      add({ do: 'move', id: step.about.id, category: forwards ? step.to : step.from })
      return step
    }
    const { about: { id, kind }, removal } = step
    const takesOff = forwards !== step.adds
    const rows = takesOff ? rowsOf(kept.data.draft, kind, id) : step.rows
    add(takesOff ? { do: 'remove', kind, id, removal } : { do: 'restore', kind, id, removal, rows })
    return { ...step, rows }
  }

  return {
    getSnapshot: () => kept,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },

    /**
     * One step of undo. `label` says what it was, for "Undo: …", and `about` is
     * what was changed. `files` are new ones the edits name, already in the bucket.
     */
    change(label: string, about: Thing, edits: Edits, { join = false, files = [] }: { join?: boolean; files?: Draft['media'] } = {}) {
      const { draft } = kept.data
      const redo = differing(draft, edits)
      if (!redo) return
      const undo = undoOf(draft, redo)
      const last = past.at(-1)
      const joins = join && last && 'undo' in last && last.label === label && last.about.kind === about.kind && last.about.id === about.id && last.joinable > Date.now()
      const step = joins ? { undo: joinEdits(undo, last.undo), redo: joinEdits(last.redo, redo) } : { undo, redo }
      // With those it no longer names, for when it is undone.
      const its = [...(joins ? last.files : []), ...files, ...filesOf(draft, undo.change ?? {})]
      past = [...(joins ? past.slice(0, -1) : past), { label, about, ...step, files: its, joinable: join ? Date.now() + JOIN_WITHIN : 0 }]
      future = []
      add({ do: 'save', edits: redo, files: its })
    },

    /** Adds something new, with all that belongs to it and the files it shows, which are in the bucket already. */
    add(kind: Removable, rows: Rows) {
      const { id } = rows[kind]![0]!
      past = [...past, { label: 'add', about: { kind, id }, removal: crypto.randomUUID(), rows, adds: true }]
      future = []
      add({ do: 'add', kind, id, rows })
    },

    remove(kind: Removable, id: string) {
      past = [...past, run({ label: 'remove', about: { kind, id }, removal: crypto.randomUUID(), adds: false, rows: {} }, true)]
      future = []
      show()
    },

    /** Puts back something from Recently removed. */
    putBack({ id: removal, kind, rows }: Removal) {
      const { id } = rows[kind]![0]!
      // Undoing it is a removal by the same id, so that a step before it which removed the thing still finds it.
      past = [...past, { label: 'put back', about: { kind, id }, removal, rows, adds: true }]
      future = []
      add({ do: 'restore', kind, id, removal, rows })
    },

    /** Moves a Project to another Category. */
    move(id: string, category: string) {
      const from = kept.data.draft.project.find((project) => project.id === id)?.category
      if (from === undefined || from === category) return
      past = [...past, run({ label: 'move to another Board', about: { kind: 'project', id }, from, to: category }, true)]
      future = []
      show()
    },

    /** Answers with what it was about. */
    undo(): Thing | undefined {
      const step = past.at(-1)
      if (!step) return undefined
      past = past.slice(0, -1)
      future = [...future, run(step, false)]
      show()
      return step.about
    },

    redo(): Thing | undefined {
      const step = future.at(-1)
      if (!step) return undefined
      future = future.slice(0, -1)
      past = [...past, run(step, true)]
      show()
      return step.about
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
