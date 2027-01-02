// A Board as the pages draw it. Lengths are in Board units (docs/adr/0003): the
// desktop Board is 1500 by 860, the phone Board 390 wide and as tall as it needs.

export type ArrangementName = 'desktop' | 'phone'

export type Picture = {
  /** Key in the media bucket. */
  file: string
  /** Real size in pixels: the only source of a piece's proportions. */
  width: number
  height: number
  /** Where it can be seen. Left out of a picture without see-through parts. */
  seen?: SeenMap
}

/**
 * A grid of `w` by `h` laid over a picture. `cells` has one bit for each of its
 * cells, rows first, in base64: set where the picture can be seen.
 */
export type SeenMap = { w: number; h: number; cells: string }

export type Pin = {
  picture: Picture
  /** The Pin's centre, as a fraction of the Item's picture. It may lie outside it. */
  x: number
  y: number
  width: number
  /** Degrees, on top of the Item's own rotation. */
  rotation: number
}

/** Where a piece sits in one Arrangement. */
export type Spot = {
  /** The centre of the picture. */
  x: number
  y: number
  width: number
  /** Degrees. */
  rotation: number
  /** Higher is in front. Items and Fixtures share one order. */
  stack: number
  /** Set only when this Arrangement shows a different picture. */
  picture?: Picture
}

export type Link = { to: 'page'; path: string } | { to: 'outside'; url: string }

type PieceBase = {
  id: string
  picture: Picture
  /** Text for screen readers. */
  alt: string
  link: Link | null
  /** A Decoration has one of these, everything else both. */
  spots: Partial<Record<ArrangementName, Spot>>
}

export type Piece =
  | (PieceBase & { kind: 'item'; pin: Pin })
  | (PieceBase & { kind: 'label' | 'plain' | 'decoration'; pin: null })

export type Board = { path: string; pieces: Piece[] }
