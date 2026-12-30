import { env } from 'cloudflare:workers'
import { createServerFn } from '@tanstack/react-start'
import { categories } from '../content/site'
import { onBinding } from './database'
import { discard } from './discard'
import { editorData } from './editor-data'
import { editorOnly } from './editor-only'
import { editsInput, moveProjectInput, newProjectInput, removeInput, restoreInput, versionInput } from './input'
import { createProject, moveProject } from './project'
import { buildHook, liveNumber, progressOf, publish, tryAgain } from './publish'
import { remove, restore } from './removal'
import { saveEdits } from './save-edits'

// The Editor's server functions. All that they do is in the modules beside this.

/** The number of the copy a development server shows (vite.config.ts), which has no published.json. */
declare const __COPY_NUMBER__: number

const run = () => onBinding(env.DB)
const live = async () => (import.meta.env.DEV ? __COPY_NUMBER__ : liveNumber(env.ASSETS))
const askForBuild = () => buildHook(env.DEPLOY_HOOK)

/** Answers with `EditorData` (editor-data.ts) as a Response, already written out. */
export const loadEditor = createServerFn()
  .middleware([editorOnly])
  .handler(async ({ context }) => {
    const data = await editorData(run(), {
      email: context.editor.email,
      live: await live(),
      canBuild: askForBuild() !== undefined,
      now: new Date(),
    })
    return new Response(data, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  })

export const loadProgress = createServerFn()
  .middleware([editorOnly])
  .handler(async () => progressOf(run(), await live(), new Date()))

export const publishDraft = createServerFn({ method: 'POST' })
  .middleware([editorOnly])
  .validator(versionInput)
  .handler(async ({ context, data }) =>
    publish(run(), {
      by: context.editor.email,
      version: data.version,
      categories,
      askForBuild: askForBuild(),
      now: new Date(),
    }),
  )

export const buildAgain = createServerFn({ method: 'POST' })
  .middleware([editorOnly])
  .handler(async () => tryAgain(run(), { askForBuild: askForBuild(), live: await live(), now: new Date() }))

export const discardChanges = createServerFn({ method: 'POST' })
  .middleware([editorOnly])
  .validator(versionInput)
  .handler(async ({ data }) => discard(run(), env.BACKUPS, { version: data.version, live: await live(), now: new Date() }))

export const saveToDraft = createServerFn({ method: 'POST' })
  .middleware([editorOnly])
  .validator(editsInput)
  .handler(async ({ data }) => saveEdits(run(), data, { categories, live: await live() }))

export const makeProject = createServerFn({ method: 'POST' })
  .middleware([editorOnly])
  .validator(newProjectInput)
  .handler(async ({ data }) => createProject(run(), data, { categories, live: await live() }))

export const moveToCategory = createServerFn({ method: 'POST' })
  .middleware([editorOnly])
  .validator(moveProjectInput)
  .handler(async ({ data }) => moveProject(run(), data, { categories, live: await live() }))

export const removeFromDraft = createServerFn({ method: 'POST' })
  .middleware([editorOnly])
  .validator(removeInput)
  .handler(async ({ context, data }) => remove(run(), { ...data, by: context.editor.email, live: await live() }))

export const restoreRemoved = createServerFn({ method: 'POST' })
  .middleware([editorOnly])
  .validator(restoreInput)
  .handler(async ({ data }) => restore(run(), data.removal))
