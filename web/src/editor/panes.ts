// The Editor's two side panes: the menu on the left, the phone view on the right.

export type Panes = { menu: boolean; phone: boolean }

/** From here there is room for both beside the Board. */
const ROOMY = 1500
/** Under this there is room for one. */
const TIGHT = 1000

/** `remembered` is what the browser kept, if anything. */
export function startingPanes(remembered: string | null, windowWidth: number): Panes {
  try {
    const { menu, phone } = JSON.parse(remembered ?? '') as Record<string, unknown>
    if (typeof menu === 'boolean' && typeof phone === 'boolean') return { menu, phone }
  } catch {
    // Nothing kept, or nothing that can be read.
  }
  return { menu: windowWidth >= ROOMY, phone: windowWidth >= ROOMY }
}

/** Those there is room for. */
export const shown = ({ menu, phone }: Panes, windowWidth: number): Panes => ({
  menu: menu && !(phone && windowWidth < TIGHT),
  phone,
})

/** After a press on one's button. */
export function press(panes: Panes, which: keyof Panes, windowWidth: number): Panes {
  const now = shown(panes, windowWidth)
  const open = !now[which]
  const other = which === 'menu' ? 'phone' : 'menu'
  return { ...now, [which]: open, [other]: now[other] && !(open && windowWidth < TIGHT) } as Panes
}
