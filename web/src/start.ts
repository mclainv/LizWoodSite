import { createCsrfMiddleware, createStart } from '@tanstack/react-start'
import { editorOnly } from './server/editor-only'

export const startInstance = createStart(() => ({
  // Listing middleware replaces TanStack's defaults, so its CSRF check is restated.
  requestMiddleware: [createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' })],
  functionMiddleware: [editorOnly],
}))
