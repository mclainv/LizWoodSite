import { useRef, useState } from 'react'
import type { Picture } from '../content/board.ts'
import { mediaPath } from '../content/media-path.ts'
import styles from './project.module.css'

/** A video of a Gallery: a still frame until it is pressed, and then it plays, with its sound. */
export function Video({ video: { file, width, height }, name }: { video: Picture; name: string }) {
  const video = useRef<HTMLVideoElement>(null)
  const [pressed, setPressed] = useState(false)

  function play() {
    const element = video.current!
    element.controls = true // before the focus, which a video takes only with them
    element.focus()
    setPressed(true)
    // Refused, say in a phone's saving mode: the controls are there to press.
    element.play().catch(() => {})
  }

  return (
    <div className={styles.video}>
      {/* There are no captions to give: the Gallery holds none with its videos. */}
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={video}
        // The #t= has iPhones draw a still frame: without it they show an empty box. Only the
        // start of the file and its index are fetched for that, not the whole of it.
        src={`${mediaPath(file)}#t=0.001`}
        preload="metadata"
        playsInline
        controls={pressed}
        width={width}
        height={height}
        aria-label={name}
      />
      {!pressed && <button type="button" className={styles.play} aria-label={`Play: ${name}`} onClick={play} />}
    </div>
  )
}
