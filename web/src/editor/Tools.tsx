// What can be done to the picked piece, besides moving it.
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { sized } from '../content/media-path.ts'
import type { ReadyFile } from '../server/editor-data.ts'
import { boards, categories } from './boards.ts'
import { nameOf, type DeskPiece, type Restack } from './desk.ts'
import { Icon, type IconName } from './Icon.tsx'
import type { Draft } from './what-changed.ts'
import styles from './editor.module.css'

export type Tool = 'order' | 'pin' | 'opens' | 'words'

const TOOLS: { tool: Tool; label: string; icon: IconName; has: (piece: DeskPiece) => boolean }[] = [
  { tool: 'order', label: 'In front', icon: 'layers', has: () => true },
  { tool: 'pin', label: 'Pin', icon: 'pin', has: (piece) => piece.pin !== null },
  { tool: 'opens', label: 'Opens', icon: 'link', has: (piece) => piece.kind !== 'decoration' },
  { tool: 'words', label: 'Describe', icon: 'words', has: (piece) => piece.kind !== 'decoration' },
]

/** `bare` leaves out the words, where there is no room for them. */
export function Tools({ piece, open, onOpen, onRemove, bare = false }: {
  piece: DeskPiece
  open: Tool | null
  onOpen: (tool: Tool | null) => void
  onRemove: () => void
  bare?: boolean
}) {
  const label = (words: string) => (bare ? undefined : <span>{words}</span>)
  return (
    <div className={styles.tools} role="toolbar" aria-label={nameOf(piece)}>
      {TOOLS.filter(({ has }) => has(piece)).map(({ tool, label: words, icon }) => (
        <button
          key={tool}
          type="button"
          className={styles.tool}
          aria-label={tool === 'words' && !piece.alt.trim() ? `${words}: nothing yet` : words}
          title={words}
          aria-expanded={open === tool}
          onClick={() => onOpen(open === tool ? null : tool)}
        >
          <Icon name={icon} />
          {label(words)}
          {tool === 'words' && !piece.alt.trim() && <em className={styles.dot} />}
        </button>
      ))}
      <button type="button" className={styles.tool} aria-label="Remove" title="Remove" onClick={onRemove}>
        <Icon name="remove" />
        {label('Remove')}
      </button>
    </div>
  )
}

/** Everything under the press, front to back. */
export function Under({ pieces, picked, onPick }: { pieces: DeskPiece[]; picked: string; onPick: (id: string) => void }) {
  if (pieces.length < 2) return null
  return (
    <div className={styles.under}>
      <small>Under your click</small>
      {pieces.map((piece) => (
        <button key={piece.id} type="button" aria-label={nameOf(piece)} aria-pressed={piece.id === picked} onClick={() => onPick(piece.id)}>
          <img {...sized(piece.picture, '38px')} alt="" draggable={false} />
        </button>
      ))}
    </div>
  )
}

const ORDERS: { how: Restack; label: string; icon?: IconName }[] = [
  { how: 'forward', label: 'Forward', icon: 'forward' },
  { how: 'backward', label: 'Backward', icon: 'backward' },
  { how: 'front', label: 'To the front' },
  { how: 'back', label: 'To the back' },
]

export function Order({ can, onRestack }: { can: (how: Restack) => boolean; onRestack: (how: Restack) => void }) {
  return (
    <div className={styles.choices}>
      {ORDERS.map(({ how, label, icon }) => (
        <button key={how} type="button" className={styles.button} disabled={!can(how)} onClick={() => onRestack(how)}>
          {icon && <Icon name={icon} />}
          {label}
        </button>
      ))}
    </div>
  )
}

export function PinChoice({ pins, chosen, onChoose }: { pins: ReadyFile[]; chosen: string; onChoose: (pin: ReadyFile) => void }) {
  return (
    <>
      <p className={styles.hint}>Drag the Pin to move it, or its corners to resize it. The computer and the phone view share it.</p>
      <div className={styles.pins}>
        {pins.map((pin, i) => (
          <button key={pin.id} type="button" aria-label={`Pin ${i + 1}`} aria-pressed={pin.file === chosen} onClick={() => onChoose(pin)}>
            <img {...sized(pin, '34px')} alt="" draggable={false} />
          </button>
        ))}
      </div>
    </>
  )
}

export type Opens = DeskPiece['opens']
const NOTHING: Opens = { project: null, board: null, url: null }

export function OpensChoice({ opens, projects, onChoose }: { opens: Opens; projects: Draft['project']; onChoose: (opens: Opens) => void }) {
  const value = opens.project ? `project ${opens.project}` : opens.board ? `board ${opens.board}` : opens.url ? 'url' : ''
  function choose(chosen: string) {
    const [sort, id] = [chosen.slice(0, chosen.indexOf(' ')), chosen.slice(chosen.indexOf(' ') + 1)]
    onChoose(sort === 'project' ? { ...NOTHING, project: id } : sort === 'board' ? { ...NOTHING, board: id } : NOTHING)
  }
  return (
    <Field label="When someone clicks it, it opens">
      <select value={value} onChange={(event) => choose(event.target.value)}>
        <option value="">Nothing</option>
        {/* Another site: only the developer sets these, but Liz can take one away. */}
        {opens.url && <option value="url">{opens.url.replace(/^(?:https?:\/\/(?:www\.)?|mailto:)/, '')}</option>}
        <optgroup label="Boards">
          {boards.map(({ slug, title }) => (
            <option key={slug} value={`board ${slug}`}>{title}</option>
          ))}
        </optgroup>
        {categories.map(({ slug, title }) => (
          <optgroup key={slug} label={`Projects in ${title}`}>
            {projects
              .filter((project) => project.category === slug)
              .sort((a, b) => a.name.localeCompare(b.name, 'en'))
              .map(({ id, name }) => (
                <option key={id} value={`project ${id}`}>{name}</option>
              ))}
          </optgroup>
        ))}
      </select>
    </Field>
  )
}

/** Saves after a pause and when it is left, whatever way that happens. */
export function Words({ value, onSave }: { value: string; onSave: (words: string) => void }) {
  const [typed, setTyped] = useState<string>()
  const save = useEffectEvent((tidy: boolean) => {
    if (typed !== undefined) onSave(tidy ? typed.trim() : typed)
  })
  useEffect(() => {
    if (typed === undefined) return
    const timer = setTimeout(() => save(false), 800)
    return () => clearTimeout(timer)
  }, [typed])
  // A press on the Board takes the box away before it can say that it lost the cursor.
  useEffect(() => () => save(true), [])

  return (
    <Field label="What is in the picture?" hint="Read aloud to visitors who can’t see it. Never shown on the page.">
      <textarea
        // It opens with a press on Describe, to be typed in.
        // oxlint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        rows={2}
        maxLength={2000}
        value={typed ?? value}
        placeholder="For example: singer in a checked dress on stage"
        onChange={(event) => setTyped(event.target.value)}
        onBlur={() => {
          if (typed !== undefined) onSave(typed.trim())
          setTyped(undefined)
        }}
      />
    </Field>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    // The control is `children`.
    // oxlint-disable-next-line jsx-a11y/label-has-associated-control
    <label className={styles.field}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}
