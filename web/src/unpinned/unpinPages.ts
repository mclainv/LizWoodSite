// Watches the router and gives each change of public page the motion. React takes
// the old page away in the same step that draws the new one, so the router is
// asked for the moment before that: its pictures are copied then, and the copies
// are laid over the new page, which is there and working from the start.
import type { AnyRouter } from '@tanstack/react-router'
import { copyOf } from './copies.ts'
import { choreograph, pairOf, type Leaving, type Move } from './motion.ts'
import { picturesIn } from './pictures.ts'

/** How long the next page's pictures in view are waited for before it moves. */
const PATIENCE = 400
/** How long a likeness stands in for a first picture that is still on its way. */
const STAND_IN = 5000

/** The page left behind, from the moment before React takes it away. */
type Left = {
  pictures: Leaving[]
  path: string
  project: boolean
  back: boolean
  press?: { x: number; y: number }
  pressed?: string
}

type Motion = {
  /** At once, to where it was going. */
  finish: () => void
  /** A press: what is under it stays put until it is let go, so that the press finds it. */
  press: (target: Element) => void
}

/** Returns how to stop watching. `layer` is where the copies go: empty, inert, over the page. */
export function unpinPages(router: AnyRouter, layer: HTMLElement) {
  let left: Left | undefined
  let motion: Motion | undefined
  let press: Left['press']
  let pressed: string | undefined
  /** For each Project, the Item last pressed to open it, which it goes back to. */
  const openedBy = new Map<string, string>()

  function leave(path: string, back: boolean) {
    const page = publicPage()
    if (!page || !canMove()) return
    const pictures = picturesIn(page).flatMap((picture) => {
      const copy = copyOf(picture)
      return copy ? [{ picture, copy }] : []
    })
    left = { pictures, path, project: isProject(page), back, press, pressed }
  }

  function arrive(path: string) {
    const from = left
    left = undefined
    press = pressed = undefined
    const page = publicPage()
    if (!from || !page) return
    motion = start(page, from, path)
  }

  function start(page: HTMLElement, from: Left, path: string): Motion {
    const olds = from.pictures
    const news = picturesIn(page)
    const toProject = isProject(page)
    const board = toProject ? olds.map(({ picture }) => picture) : news
    const project = toProject ? news : olds.map(({ picture }) => picture)
    const projectPath = decodeURI(toProject ? path : from.path)
    const pair =
      toProject === from.project
        ? undefined
        : pairOf(board, project, projectPath, toProject ? from.pressed : openedBy.get(projectPath))
    if (pair && toProject && pair.item.id) openedBy.set(projectPath, pair.item.id)

    let over = false
    const moves: Move[] = []
    const stops: (() => void)[] = []
    function after(ms: number, then: () => void) {
      const timer = setTimeout(then, ms)
      stops.push(() => clearTimeout(timer))
    }
    function on(target: EventTarget, type: string, then: () => void) {
      target.addEventListener(type, then, true)
      stops.push(() => target.removeEventListener(type, then, true))
    }

    // Under the copies the new page is already in place, its own pictures held
    // at their first moment. What rises from below it must not make it longer.
    function finish() {
      if (over) return
      over = true
      for (const { animation } of moves) animation.cancel()
      for (const stop of stops) stop()
    }

    function setUp() {
      page.style.overflow = 'clip'
      stops.push(() => page.style.removeProperty('overflow'))
      layer.replaceChildren(...olds.map(({ copy }) => copy.element))
      stops.push(() => layer.replaceChildren())
      const press = from.press ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.4 }
      const made = choreograph({ olds, news, pair, toProject, back: from.back, press }, moves)
      for (const { picture, copy } of olds) if (made.unshown.has(picture)) copy.element.remove()
      return made.standIn
    }

    function hold(target: Element) {
      // Once over, pausing what was cancelled would set it going again.
      if (over) return
      const control = target.closest('a[href], button')
      const under = moves.filter(
        ({ element, fades }) => !fades && control && (element.contains(control) || control.contains(element)),
      )
      if (under.length === 0) return finish()
      layer.replaceChildren()
      for (const move of moves) {
        if (under.includes(move)) move.animation.pause()
        else move.animation.cancel()
      }
      // Let go once the click it makes has found it, or when the press turns into something else.
      on(window, 'click', finish)
      on(window, 'pointercancel', finish)
      on(window, 'pointerup', () => after(300, finish))
      const began = press!
      const moved = (event: Event) => {
        const { clientX, clientY } = event as PointerEvent
        if (Math.hypot(clientX - began.x, clientY - began.y) > 5) finish()
      }
      window.addEventListener('pointermove', moved, true)
      stops.push(() => window.removeEventListener('pointermove', moved, true))
    }

    // The copies stay where they are, so anything that moves the page under them ends it.
    const { scrollX, scrollY, innerWidth } = window
    on(window, 'scroll', () => (window.scrollX !== scrollX || window.scrollY !== scrollY) && finish())
    on(window, 'resize', () => window.innerWidth !== innerWidth && finish())

    async function play(standIn: ReturnType<typeof setUp>) {
      const inView = news.flatMap(({ content, pin }) => [content, pin?.querySelector('img')])
      const awaited = inView.filter((image) => image instanceof HTMLImageElement)
      await Promise.race([
        Promise.allSettled(awaited.map((image) => image.decode?.())),
        new Promise((done) => after(PATIENCE, () => done(undefined))),
      ])
      if (over) return
      // Never a page of holes: it simply changes. A pressed picture is the
      // exception, since its likeness can carry the change until the real one comes.
      if (!pair && awaited.some((image) => !image.complete)) return finish()

      const first = toProject ? pair?.first.content : pair?.item.content
      const late = first instanceof HTMLImageElement && !first.complete ? first : undefined
      // It stays as solid as it is until the picture it stands in for has come.
      if (late) standIn?.fade?.cancel()
      const playing = moves.map(({ animation }) => animation).filter((animation) => animation.playState === 'paused')
      for (const animation of playing) animation.play()
      after(late ? 4000 + STAND_IN : 4000, finish) // for an animation that never says it is done
      await Promise.allSettled(playing.map((animation) => animation.finished))
      if (over) return
      if (late && standIn) {
        await new Promise((done) => {
          on(late, 'load', () => done(undefined))
          on(late, 'error', () => done(undefined))
          after(STAND_IN, () => done(undefined))
        })
        if (over) return
        await standIn.element.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'both' }).finished
      }
      finish()
    }

    // Whatever goes wrong, the page is not left held.
    try {
      play(setUp()).catch(finish)
    } catch (error) {
      finish()
      throw error
    }
    return { finish, press: hold }
  }

  const stops = [
    router.subscribe('onBeforeLoad', () => {
      motion?.finish()
      left = motion = undefined
    }),
    // The last moment the old page is in the document: React has yet to draw the next.
    router.subscribe('onBeforeRouteMount', ({ fromLocation, toLocation, pathChanged }) => {
      // Not the first page of a visit, and not a change within a page.
      if (!fromLocation || !pathChanged) return
      leave(fromLocation.pathname, toLocation.state.__TSR_index < fromLocation.state.__TSR_index)
    }),
    // The next page is drawn and scrolled to its place, and nothing has been painted since.
    router.subscribe('onRendered', ({ toLocation }) => {
      arrive(toLocation.pathname) // the router reports what this throws
    }),
  ]

  function pointerDown(event: PointerEvent) {
    press = { x: event.clientX, y: event.clientY }
    motion?.press(event.target as Element)
  }

  function clicked(event: MouseEvent) {
    const target = event.target as Element
    pressed = target.closest<HTMLElement>('[data-piece]')?.dataset.piece
    // From the keyboard there is no pointer: what was pressed says where.
    if (event.detail === 0) {
      const box = target.getBoundingClientRect()
      press = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }
  }

  window.addEventListener('pointerdown', pointerDown, true)
  window.addEventListener('click', clicked, true)

  return () => {
    motion?.finish()
    for (const stop of stops) stop()
    window.removeEventListener('pointerdown', pointerDown, true)
    window.removeEventListener('click', clicked, true)
  }
}

/** A Board or a Project's page: what has the paper. The Editor and the not-found page have none. */
const publicPage = () => document.querySelector<HTMLElement>('[data-paper]')?.parentElement ?? undefined

const isProject = (page: HTMLElement) => page.querySelector('[data-entry]') !== null

const canMove = () =>
  typeof Element.prototype.animate === 'function' &&
  typeof DOMMatrix === 'function' &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches
