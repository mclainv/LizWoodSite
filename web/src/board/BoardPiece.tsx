import type { AnimationEvent, ComponentProps, CSSProperties, ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import type { ArrangementName, Link as PieceLink, Piece, Spot } from '../content/board.ts'
import { sized } from '../content/media-path.ts'
import { FALL_PAUSE, PHONE_SCREEN, drawnWidth, pictureIn } from './coordinates.ts'
import styles from './piece.module.css'

export type BoardPieceProps = {
  piece: Piece
  /** Its place in each Arrangement's stack, a whole number. */
  stack: Partial<Record<ArrangementName, number>>
  /** What differs from the stored spots, for instance where it has been moved to. */
  moved?: Partial<Record<ArrangementName, Partial<Spot>>>
  /** Set while it falls: how far in Board units, and for how long after the pause. */
  falling?: { distance: number; seconds: number }
  onFallen?: () => void
  /** For the Pin, which is a button only when there is this to call. */
  onUnpin?: (pin: HTMLElement) => void
  /** For the box that holds the picture and the Pin. */
  handlers?: Omit<ComponentProps<'div'>, 'children' | 'className' | 'style'>
  /** Drawn over the picture, turning with it. */
  children?: ReactNode
}

/**
 * One Item or Fixture, holding both Arrangements' numbers: the stylesheet picks
 * the ones for this screen, so it is in place before any script runs.
 */
export function BoardPiece({ piece, stack, moved, falling, onFallen, onUnpin, handlers, children }: BoardPieceProps) {
  const desktop = piece.spots.desktop && { ...piece.spots.desktop, ...moved?.desktop }
  const phone = piece.spots.phone && { ...piece.spots.phone, ...moved?.phone }
  const desktopPicture = pictureIn(piece, 'desktop')
  const phonePicture = pictureIn(piece, 'phone')

  const style = {
    ...spotVariables('d', desktop, desktopPicture, stack.desktop),
    ...spotVariables('p', phone, phonePicture, stack.phone),
    ...(falling && {
      '--fall-distance': falling.distance,
      animationDuration: `${falling.seconds}s`,
      animationDelay: `${FALL_PAUSE}s`,
    }),
  } as CSSProperties

  const only = desktop && phone ? undefined : desktop ? 'desktop' : 'phone'
  const width = drawnWidth({ desktop: desktop?.width, phone: phone?.width })
  const image = (
    <img
      // Before the address, which starts the loading. So that nothing is fetched for the screens it is hidden on.
      loading={only && 'lazy'}
      {...sized(desktop ? desktopPicture : phonePicture, width)}
      alt={piece.alt}
      draggable={false}
    />
  )
  const { srcSet, sizes } = sized(phonePicture, width)
  const picture =
    !only && desktopPicture.file !== phonePicture.file ? (
      <picture>
        <source media={PHONE_SCREEN} srcSet={srcSet} sizes={sizes} />
        {image}
      </picture>
    ) : (
      image
    )

  return (
    <div
      {...handlers}
      className={falling ? `${styles.piece} ${styles.falling}` : styles.piece}
      style={style}
      data-piece={piece.id}
      data-kind={piece.kind}
      data-only={only}
      inert={falling !== undefined}
      onAnimationEnd={(event: AnimationEvent) => event.target === event.currentTarget && onFallen?.()}
    >
      {piece.link ? <Opens link={piece.link}>{picture}</Opens> : picture}
      {children}
      {piece.pin && (
        <button
          type="button"
          className={styles.pin}
          style={
            {
              '--pin-x': piece.pin.x,
              '--pin-y': piece.pin.y,
              '--pin-width': piece.pin.width,
              '--pin-turn': `${piece.pin.rotation}deg`,
            } as CSSProperties
          }
          aria-label={`Unpin ${piece.alt}`.trim()}
          disabled={!onUnpin}
          onClick={(event) => onUnpin?.(event.currentTarget)}
        >
          <img
            {...sized(piece.pin.picture, drawnWidth({ desktop: piece.pin.width, phone: piece.pin.width }))}
            alt=""
            draggable={false}
          />
        </button>
      )}
    </div>
  )
}

/** A real link, so that it can be read out, reached by keyboard and opened in a new tab. */
function Opens({ link, children }: { link: PieceLink; children: ReactNode }) {
  return link.to === 'page' ? (
    <Link to={link.path} className={styles.link} draggable={false}>
      {children}
    </Link>
  ) : (
    <a
      href={link.url}
      className={styles.link}
      draggable={false}
      {...(!link.url.startsWith('mailto:') && { target: '_blank', rel: 'noopener' })}
    >
      {children}
    </a>
  )
}

/** One Arrangement's custom properties, their names starting with its letter. */
function spotVariables(letter: 'd' | 'p', spot: Spot | undefined, picture: { width: number; height: number }, stack = 0) {
  if (!spot) return {}
  return {
    [`--${letter}x`]: spot.x,
    [`--${letter}y`]: spot.y,
    [`--${letter}w`]: spot.width,
    [`--${letter}a`]: picture.height / picture.width,
    [`--${letter}r`]: `${spot.rotation}deg`,
    [`--${letter}z`]: stack,
  }
}
