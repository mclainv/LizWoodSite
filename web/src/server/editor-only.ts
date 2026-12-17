import { createMiddleware } from '@tanstack/react-start'
import { requireAccess } from './access'

/**
 * Every server function belongs to the Editor, so every one requires Access.
 * It runs globally (src/start.ts), so a function that forgets it is still
 * guarded. List it on each function as well, to type `context.editor`;
 * TanStack runs a middleware once however many times it is listed.
 */
export const editorOnly = createMiddleware({ type: 'function' }).server(async ({ next }) =>
  next({ context: { editor: await requireAccess() } }),
)
