import { env } from 'cloudflare:workers'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { getRequest, getRequestHeader, setResponseStatus } from '@tanstack/react-start/server'

export type EditorIdentity = { email: string }

let keys: ReturnType<typeof createRemoteJWKSet> | undefined

/**
 * Confirms the request came through Cloudflare Access, by verifying the signed
 * header Access adds. Runs before every server function (src/start.ts). The
 * app holds no login code of its own.
 */
export async function requireAccess(): Promise<EditorIdentity> {
  // Local development has no Access in front of it. Skipped only for a dev
  // build answering on this machine, so a dev build deployed by mistake still
  // checks every request.
  if (import.meta.env.DEV && isLocalhost(new URL(getRequest().url).hostname)) {
    return { email: 'local-dev@localhost' }
  }

  const token = getRequestHeader('cf-access-jwt-assertion')
  if (!token) return deny('no Access token on the request')
  if (!env.ACCESS_AUD) return deny('ACCESS_AUD is not set for this deployment')

  keys ??= createRemoteJWKSet(new URL(`${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`))
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: env.ACCESS_TEAM_DOMAIN,
      audience: env.ACCESS_AUD,
    })
    if (typeof payload.email !== 'string') return deny('the Access token carries no email')
    return { email: payload.email }
  } catch (error) {
    return deny(`the Access token failed verification: ${String(error)}`)
  }
}

function isLocalhost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
}

function deny(reason: string): never {
  console.warn(`Access check refused a request: ${reason}`)
  setResponseStatus(403)
  throw new Error('Forbidden: this request did not come through Cloudflare Access.')
}
