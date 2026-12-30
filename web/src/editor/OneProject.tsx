// A Project: what it still needs, its name and Board, its lettering, and its Gallery.
import { useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import type { ArrangementName } from '../content/board.ts'
import { mediaPath, sized } from '../content/media-path.ts'
import type { Uploaded } from '../server/upload.ts'
import { newPiece } from './add.ts'
import { boards, categories } from './boards.ts'
import { nameOf, piecesOn } from './desk.ts'
import { Field, Typed } from './fields.tsx'
import { Icon } from './Icon.tsx'
import type { Keeper, Kept } from './keeper.ts'
import { Tag } from './Projects.tsx'
import { galleryOf, inOrder, newEntry, statesOf } from './projects.ts'
import { LACKS } from './sentences.ts'
import { Upload } from './Upload.tsx'
import type { Uploads } from './uploads.ts'
import { useOrder } from './useOrder.ts'
import { lacking, type Draft } from './what-changed.ts'
import styles from './editor.module.css'

type Project = Draft['project'][number]
type File = Draft['media'][number]

/** Files arrive when they arrive: by then the Project may be gone. */
const isThere = (keeper: Keeper, id: string) => keeper.getSnapshot().data.draft.project.some((project) => project.id === id)

export function OneProject({ keeper, kept: { data }, project, uploads, view, onPinned }: {
  keeper: Keeper
  kept: Kept
  project: Project
  uploads: Uploads
  /** Where a picture of it would be pinned. */
  view: ArrangementName
  /** Hears of the piece that was pinned to its Board. */
  onPinned: (id: string) => void
}) {
  const { draft, live, ready } = data
  const { id } = project
  const [asking, setAsking] = useState(false)
  const navigate = useNavigate()
  const state = useMemo(() => statesOf(draft, live?.site ?? null), [draft, live]).get(id)
  const isLive = live?.site.project.some((one) => one.id === id) ?? false
  const lacks = lacking(project, draft.gallery_entry)
  const files = new Map(draft.media.map((file) => [file.id, file]))
  const category = categories.find(({ slug }) => slug === project.category)
  const opening = boards.flatMap(({ slug, title }) =>
    piecesOn(draft, ready, slug).filter((piece) => piece.opens.project === id).map((piece) => ({ piece, on: title })),
  )
  const first = galleryOf(draft, id).find((entry) => files.get(entry.media_id)?.kind === 'image')

  const change = (label: string, columns: Partial<Pick<Project, 'name' | 'description_text'>>) =>
    keeper.change(label, { kind: 'project', id }, { change: { project: [{ id, ...columns }] } }, { join: true })
  const swap = (label: string, column: 'title_media_id' | 'description_media_id') => (file: Uploaded['file']) => {
    if (isThere(keeper, id)) keeper.change(label, { kind: 'project', id }, { change: { project: [{ id, [column]: file.id }] } }, { files: [file] })
  }

  function pinFirst() {
    const file = files.get(first!.media_id)!
    const rows = newPiece(draft, ready, { board: project.category, kind: 'item', file, view, alt: first!.alt, project: id })
    keeper.add('piece', rows)
    onPinned(rows.piece[0]!.id)
    void navigate({ to: '/edit', search: { board: project.category } })
  }

  return (
    <>
      <Link to="/edit" search={{ page: 'projects' }} className={styles.crumb}>
        <Icon name="left" />
        Projects
      </Link>
      <header className={styles.head}>
        <h1>{project.name}</h1>
        <Tag state={state} />
      </header>

      {lacks.length > 0 ? (
        <section className={styles.needs} data-state="unfinished" aria-label="Still needs">
          <b>Still needs</b>
          <ul>
            {lacks.map((lack) => (
              <li key={lack}>{LACKS[lack]}</li>
            ))}
          </ul>
          <p>It stays in your Draft until then. You can publish everything else.</p>
        </section>
      ) : (
        opening.length === 0 && first && (
          <section className={styles.needs}>
            <b>Finished.</b>
            <p>Nothing on the {category?.title} Board opens it yet.</p>
            <button type="button" className={styles.button} onClick={pinFirst}>
              <Icon name="pin" />
              Pin its first picture there
            </button>
          </section>
        )
      )}

      <div className={styles.halves}>
        <Typed
          label="Name"
          value={project.name}
          needed
          maxLength={200}
          hint={isLive ? 'Its web address stays the same when you rename it.' : undefined}
          onSave={(name) => change('rename', { name })}
        />
        <Field label="Board" hint={isLive ? 'If you move it, old links still find it.' : undefined}>
          <select value={project.category} onChange={(event) => keeper.move(id, event.target.value)}>
            {categories.map(({ slug, title }) => (
              <option key={slug} value={slug}>{title}</option>
            ))}
          </select>
        </Field>
        <Lettered label="Hand-lettered title" file={files.get(project.title_media_id ?? '')}>
          <Upload uploads={uploads} place={`${id} title`} onFile={swap('swap the title', 'title_media_id')}>
            {project.title_media_id ? 'Swap it' : 'Choose a picture'}
          </Upload>
        </Lettered>
        <div className={styles.half}>
          <Lettered label="Hand-lettered Description" file={files.get(project.description_media_id ?? '')}>
            <Upload uploads={uploads} place={`${id} description`} onFile={swap('swap the Description', 'description_media_id')}>
              {project.description_media_id ? 'Swap it' : 'Choose a picture'}
            </Upload>
          </Lettered>
          <Typed
            label="The same words, typed out"
            hint="For search engines and screen readers. Not shown on the page."
            value={project.description_text}
            rows={4}
            needed={isLive}
            maxLength={20_000}
            onSave={(description_text) => change('type the Description', { description_text })}
          />
        </div>
      </div>

      <Gallery keeper={keeper} draft={draft} project={project} files={files} uploads={uploads} keepsOne={isLive} />

      <footer className={styles.end}>
        {asking ? (
          <section className={styles.needs}>
            <b>Remove {project.name}?</b>
            {opening.length > 0 && (
              <>
                <p>This also takes what opens it off the Boards:</p>
                <ul>
                  {opening.map(({ piece, on }) => (
                    <li key={piece.id}>{nameOf(piece)}, on {on}</li>
                  ))}
                </ul>
              </>
            )}
            <p>You can bring it all back for 30 days, from Recently removed.</p>
            <div className={styles.row}>
              <button
                type="button"
                className={`${styles.button} ${styles.main}`}
                onClick={() => {
                  keeper.remove('project', id)
                  void navigate({ to: '/edit', search: { page: 'projects' } })
                }}
              >
                Remove it
              </button>
              <button type="button" className={styles.button} onClick={() => setAsking(false)}>
                Keep it
              </button>
            </div>
          </section>
        ) : (
          <button type="button" className={styles.button} onClick={() => setAsking(true)}>
            <Icon name="remove" />
            Remove this Project
          </button>
        )}
      </footer>
    </>
  )
}

/** One of the two pictures of Liz's own lettering, on the site's paper. */
function Lettered({ label, file, children }: { label: string; file: File | undefined; children: React.ReactNode }) {
  return (
    <fieldset className={styles.half} aria-label={label}>
      <span className={styles.label}>{label}</span>
      <div className={styles.paper}>{file ? <img {...sized(file, '400px')} alt="" draggable={false} /> : <p>Nothing here yet</p>}</div>
      {children}
    </fieldset>
  )
}

function Gallery({ keeper, draft, project, files, uploads, keepsOne }: {
  keeper: Keeper
  draft: Draft
  project: Project
  files: Map<string, File>
  uploads: Uploads
  /** Whether its last picture has to stay, as on a Project visitors can see. */
  keepsOne: boolean
}) {
  const entries = galleryOf(draft, project.id)
  const order = useOrder(entries.map((entry) => entry.id), (ids) => keeper.change('put the Gallery in order', { kind: 'project', id: project.id }, inOrder(ids)))
  const description = files.get(project.description_media_id ?? '')
  // Room is left for the Description, which visitors always see second.
  const at = (place: number) => ({ order: place === 0 ? 0 : place + 1 })
  return (
    <section aria-label="Gallery">
      <header className={styles.head}>
        <h2>Gallery</h2>
        <Upload
          uploads={uploads}
          place={`${project.id} gallery`}
          gallery
          onFile={(file) => {
            const { draft: now } = keeper.getSnapshot().data
            if (isThere(keeper, project.id)) keeper.add('gallery_entry', newEntry(now, project.id, file))
          }}
        >
          <Icon name="plus" />
          Add pictures or MP4 video
        </Upload>
      </header>
      <ul ref={order.list} className={styles.gallery}>
        {entries.map((entry, i) => {
          const file = files.get(entry.media_id)
          const name = entry.alt.trim() || `${file?.kind === 'video' ? 'video' : 'picture'} ${i + 1}`
          return (
            <li key={entry.id} data-id={entry.id} data-held={order.held === entry.id || undefined} style={at(order.placeOf(entry.id))}>
              <div className={styles.shot}>
                {file && <Shot file={file} />}
                <button type="button" className={styles.grip} aria-label={`Move ${name}`} title="Drag to move it, or use the arrow keys" {...order.grip(entry.id)}>
                  <Icon name="grip" />
                </button>
                {!(keepsOne && entries.length === 1) && (
                  <button type="button" aria-label={`Remove ${name}`} title="Remove" onClick={() => keeper.remove('gallery_entry', entry.id)}>
                    <Icon name="remove" />
                  </button>
                )}
              </div>
              <Typed
                label="Describe it"
                placeholder="What is in it?"
                rows={2}
                value={entry.alt}
                maxLength={2000}
                onSave={(alt) => keeper.change('describe', { kind: 'gallery_entry', id: entry.id }, { change: { gallery_entry: [{ id: entry.id, alt }] } }, { join: true })}
              />
            </li>
          )
        })}
        {description && (
          <li className={styles.fixed} style={{ order: 1 }}>
            <div className={styles.shot}>
              <img {...sized(description, '220px')} alt="" draggable={false} />
            </div>
            <p className={styles.hint}>The Description is always second</p>
          </li>
        )}
      </ul>
    </section>
  )
}

function Shot({ file }: { file: File }) {
  if (file.kind === 'image') return <img {...sized(file, '220px')} loading="lazy" alt="" draggable={false} />
  return (
    <>
      {/* Only a still frame of it, which the #t= has iPhones draw. */}
      <video src={`${mediaPath(file.file)}#t=0.001`} preload="metadata" muted playsInline />
      <em>Video</em>
    </>
  )
}
