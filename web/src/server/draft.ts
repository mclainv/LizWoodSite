import { env } from 'cloudflare:workers'
import { createServerFn } from '@tanstack/react-start'
import { categories } from '../content/site'
import { onBinding } from './database'
import { editorOnly } from './editor-only'
import { saveCopy } from './save-copy'

/** Saves the Draft as a published copy, signed by whoever asked. The next build of the site shows it. */
export const saveDraftAsCopy = createServerFn({ method: 'POST' })
  .middleware([editorOnly])
  .handler(async ({ context }) => {
    const { email } = context.editor
    return { email, ...(await saveCopy(onBinding(env.DB), email, categories)) }
  })
