// A Board as it is stored (docs/adr/0003). Lengths are in Board units: the
// desktop Board is 1500 by 860, the phone Board 390 wide and as tall as it needs.

export type Picture = {
  id: string
  /** Key in the media bucket. */
  file: string
  /** Real size in pixels: the only source of a piece's proportions. */
  width: number
  height: number
}

type PieceBase = {
  id: string
  /** Path of the Board it is on. */
  board: string
  pictureId: string
  /** Text for screen readers. */
  alt: string
  link: string | null
}

/** What a piece is, whichever Arrangement it is seen in. */
export type Piece =
  | (PieceBase & { kind: 'item'; pin: Pin })
  | (PieceBase & { kind: 'label' | 'plain' | 'decoration'; pin: null })

export type Pin = {
  pictureId: string
  /** The Pin's centre, as a fraction of the Item's picture. */
  x: number
  y: number
  width: number
  rotation: number
}

/** Where a piece sits in one Arrangement. Everything but a Decoration has one of these for each. */
export type Placement = {
  pieceId: string
  arrangement: 'desktop' | 'phone'
  /** The centre of the picture. */
  x: number
  y: number
  width: number
  /** Degrees. */
  rotation: number
  /** Higher is in front. Items and Fixtures share one order. */
  stack: number
  waiting: boolean
  /** Set only when this Arrangement shows a different picture. */
  pictureId: string | null
}
