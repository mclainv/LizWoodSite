import { env } from 'cloudflare:workers'
import { getRequest, setResponseStatus } from '@tanstack/react-start/server'
import { checkPass, type EditorIdentity } from './pass'

/**
 * Confirms a request came through Cloudflare Access, by verifying the signed
 * header Access adds, and says who sent it. Throws for anyone else. The app
 * holds no login code of its own.
 */
export async function whoSent(request: Request): Promise<EditorIdentity> {
  // Local development has no Access in front of it. Skipped only for a dev
  // build answering on this machine, so a dev build deployed by mistake still
  // checks every request.
  if (import.meta.env.DEV && isLocalhost(new URL(request.url).hostname)) {
    return { email: 'local-dev@localhost' }
  }

  try {
    return await checkPass(request.headers.get('cf-access-jwt-assertion') ?? undefined, {
      teamDomain: env.ACCESS_TEAM_DOMAIN,
      audience: env.ACCESS_AUD,
    })
  } catch (reason) {
    console.warn(`Access check refused a request: ${String(reason)}`)
    throw new Error('Forbidden: this request did not come through Cloudflare Access.')
  }
}

/** The same for the request being answered. Runs before every server function (src/start.ts). */
export async function requireAccess(): Promise<EditorIdentity> {
  try {
    return await whoSent(getRequest())
  } catch (reason) {
    setResponseStatus(403)
    throw reason
  }
}

function isLocalhost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
}
