import type { Refused } from '../server/change-draft.ts'
import type { Uploaded } from '../server/upload.ts'
import type { Chosen } from './picture.ts'

// The files on their way to the bucket. They are kept apart from what shows
// them, so that Liz can go and do something else while a video goes up.

type Stored = Uploaded['file']

/** How it goes in one place: a Project's Gallery, its title, … */
export type Going = {
  /** The one on its way, from 1, of `count`; 0 while none is. */
  at: number
  count: number
  /** How much of that one has gone, from 0 to 1. */
  share: number
  /** What was not taken, and why. */
  refused: { name: string; why: string }[]
  /** Whether it stopped at one that did not arrive. `again` goes on with that one. */
  lost: boolean
}

export type Uploads = ReturnType<typeof keepUploads>

export function keepUploads({ lookAt, send }: {
  lookAt: (file: File, takes: { videos: boolean }) => Promise<Chosen | Refused>
  send: (chosen: Chosen, onShare: (share: number) => void) => Promise<Uploaded | Refused>
}) {
  let going: ReadonlyMap<string, Going> = new Map()
  /** What each place would do to go on. */
  const waiting = new Map<string, () => Promise<void>>()
  const listeners = new Set<() => void>()

  function show(place: string, now: Going | undefined) {
    const next = new Map(going)
    if (now) next.set(place, now)
    else next.delete(place)
    going = next
    for (const listener of listeners) listener()
  }

  /** One after the other, so that they arrive in the order chosen. */
  async function run(place: string, left: (File | Chosen)[], now: Going, videos: boolean, onFile: (file: Stored) => void) {
    let state = now
    const update = (change: Partial<Going>) => show(place, (state = { ...state, ...change }))
    for (const [i, one] of left.entries()) {
      update({ at: state.count - left.length + i + 1, share: 0, lost: false })
      const chosen = one instanceof File ? await lookAt(one, { videos }) : one
      let answer: Uploaded | Refused
      try {
        answer = 'refused' in chosen ? chosen : await send(chosen, (share) => update({ share }))
      } catch {
        // The same one again, by the same id.
        waiting.set(place, () => run(place, [chosen as Chosen, ...left.slice(i + 1)], state, videos, onFile))
        return update({ at: 0, lost: true })
      }
      if ('refused' in answer) {
        const name = one instanceof File ? one.name : one.file.name
        update({ refused: [...state.refused, { name, why: answer.refused }] })
      } else onFile(answer.file)
    }
    if (state.refused.length > 0) update({ at: 0 })
    else show(place, undefined)
  }

  return {
    getSnapshot: () => going,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },

    /** Sends files to a place that has none on their way. `onFile` hears of each when it is in the bucket. */
    async start(place: string, files: File[], { videos = false }: { videos?: boolean }, onFile: (file: Stored) => void) {
      if (files.length === 0 || going.get(place)?.at) return
      waiting.delete(place)
      await run(place, files, { at: 1, count: files.length, share: 0, refused: [], lost: false }, videos, onFile)
    },

    /** Goes on with what did not arrive. */
    async again(place: string) {
      const goOn = waiting.get(place)
      waiting.delete(place)
      await goOn?.()
    },
  }
}
