// A Project's page: the explore sign in the corner, the logo, "Category →
// Project" lettered, the Gallery in one column, and at its end the Projects
// before and after.
import { useId, useState, type CSSProperties } from 'react'
import { Link } from '@tanstack/react-router'
import arrow from '../assets/arrow.webp'
import logo from '../assets/logo.webp'
import board from '../board/board.module.css'
import type { Entry } from '../content/gallery.ts'
import { sized } from '../content/media-path.ts'
import type { Category, Project } from '../content/site.ts'
import { ExploreSign } from '../menu/Menu.tsx'
import { Video } from './Video.tsx'
import { Viewer, type ViewerPicture } from './Viewer.tsx'
import styles from './project.module.css'

/** How wide the Gallery's column is drawn (project.module.css). */
const COLUMN = '(max-width: 759px) 100vw, min(920px, 62vw)'

type Props = { category: Category; project: Project; gallery: Entry[] }

export function ProjectPage({ category, project, gallery }: Props) {
  /** Which of the pictures is open full size. */
  const [viewing, setViewing] = useState<number>()
  // What the viewer steps through: every picture of the Gallery, but no video.
  const pictures: ViewerPicture[] = []
  const entries = gallery.map((entry, i) => {
    if (entry.kind === 'video') {
      return <Video key={i} video={entry.video} name={entry.alt || `Video of ${project.title}`} />
    }
    const description = entry.kind === 'description'
    const picture = {
      picture: entry.picture,
      alt: description ? `Description of ${project.title}` : entry.alt || `Picture of ${project.title}`,
      description,
    }
    const at = pictures.push(picture) - 1
    const words = description ? entry.words : undefined
    return <Picture key={i} picture={entry.picture} alt={picture.alt} words={words} first={i === 0} onOpen={() => setViewing(at)} />
  })

  return (
    <>
      {/* Everything of this page and nothing shared, as a Board has it. */}
      <main className={styles.page}>
        <div className={board.paper} data-paper />
        <ExploreSign />
        <div className={styles.column}>
          <Link to="/" className={styles.logo} draggable={false}>
            <img src={logo} alt="Liz Wood" width={400} height={282} draggable={false} />
          </Link>
          <div className={styles.crumb}>
            <Link
              to="/$category"
              params={{ category: category.slug }}
              className={`${styles.lettering} ${styles.category}`}
              style={proportions(category.titlePicture)}
              draggable={false}
            >
              <img {...category.titlePicture} alt={category.title} draggable={false} />
            </Link>
            <img src={arrow} alt="" className={styles.to} width={66} height={179} draggable={false} />
            <h1 className={`${styles.lettering} ${styles.name}`} style={proportions(project.titlePicture)}>
              {/* Read out and searched for; what is seen is Liz's lettering. */}
              <span className={board.title}>{project.title}</span>
              <Lettering project={project} alt="" heights={[34, 21]} />
            </h1>
          </div>
          <div className={styles.gallery}>
            {entries.map((entry, i) => (
              // The Gallery never changes while it is shown.
              <div key={i} data-entry={i}>
                {entry}
              </div>
            ))}
          </div>
          <Neighbours category={category} project={project} />
        </div>
      </main>
      {viewing !== undefined && (
        <Viewer title={project.title} pictures={pictures} first={viewing} onClose={() => setViewing(undefined)} />
      )}
    </>
  )
}

type PictureProps = { picture: ViewerPicture['picture']; alt: string; words?: string; first: boolean; onOpen: () => void }

/** One picture of the Gallery, which a press opens full size. `words` are a Description's. */
function Picture({ picture, alt, words, first, onOpen }: PictureProps) {
  const id = useId()
  return (
    <>
      <button type="button" className={styles.picture} aria-describedby={words ? id : undefined} onClick={onOpen}>
        {/* How to load it, before the address, which starts the loading. */}
        <img
          loading={first ? undefined : 'lazy'}
          fetchPriority={first ? 'high' : undefined}
          {...sized(picture, COLUMN)}
          alt={alt}
          draggable={false}
        />
      </button>
      {words && (
        <p id={id} className={board.title}>
          {words}
        </p>
      )}
    </>
  )
}

/** The Projects before and after in the same Category. At either end, the Category leads back to its Board. */
function Neighbours({ category, project }: { category: Category; project: Project }) {
  const at = category.projects.findIndex(({ slug }) => slug === project.slug)
  const back = (
    <Link
      to="/$category"
      params={{ category: category.slug }}
      className={`${styles.lettering} ${styles.back}`}
      style={proportions(category.titlePicture)}
      draggable={false}
    >
      <img {...category.titlePicture} alt={`Back to ${category.title}`} draggable={false} />
    </Link>
  )
  const neighbour = (other: Project | undefined, which: 'Previous' | 'Next') =>
    other ? (
      <Link
        to="/$category/$project"
        params={{ category: category.slug, project: other.slug }}
        className={styles.lettering}
        style={proportions(other.titlePicture)}
        draggable={false}
      >
        <Lettering project={other} alt={`${which}: ${other.title}`} heights={[38, 30]} />
      </Link>
    ) : (
      back
    )
  return (
    <nav className={styles.neighbours} aria-label={`More in ${category.title}`}>
      <div className={styles.previous}>
        <img src={arrow} alt="" width={66} height={179} draggable={false} />
        {neighbour(category.projects[at - 1], 'Previous')}
      </div>
      <div className={styles.next}>
        {neighbour(category.projects[at + 1], 'Next')}
        <img src={arrow} alt="" width={66} height={179} draggable={false} />
      </div>
    </nav>
  )
}

/** A Project's name as Liz lettered it, drawn this many px tall on a wide screen and on a phone. */
function Lettering({ project, alt, heights: [wide, phone] }: { project: Project; alt: string; heights: [number, number] }) {
  if (!project.titlePicture) {
    // Unfinished, in the preview.
    return (
      <>
        {alt && <span className={board.title}>{alt}</span>}
        <span aria-hidden="true">{project.title}</span>
      </>
    )
  }
  const { width, height } = project.titlePicture
  const drawn = (tall: number) => `${Math.ceil((tall * width) / height)}px`
  return <img {...sized(project.titlePicture, `(max-width: 759px) ${drawn(phone)}, ${drawn(wide)}`)} alt={alt} draggable={false} />
}

/** For `.lettering`, which works its width out from the height it is to have. */
function proportions(picture: { width: number; height: number } | null) {
  return picture ? ({ '--ratio': picture.width / picture.height } as CSSProperties) : undefined
}
