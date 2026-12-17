import { env } from 'cloudflare:workers'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { getRequestHeader, setResponseStatus } from '@tanstack/react-start/server'

export type EditorIdentity = { email: string }

let keys: ReturnType<typeof createRemoteJWKSet> | undefined

/**
 * Confirms the request came through Cloudflare Access, by verifying the signed
 * header Access adds. Every server function calls this before doing anything.
 * The app holds no login code of its own.
 */
export async function requireAccess(): Promise<EditorIdentity> {
  if (import.meta.env.DEV) return { email: 'local-dev@localhost' }

  const token = getRequestHeader('cf-access-jwt-assertion')
  if (!token || !env.ACCESS_AUD) return deny()

  keys ??= createRemoteJWKSet(new URL(`${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`))
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: env.ACCESS_TEAM_DOMAIN,
      audience: env.ACCESS_AUD,
    })
    if (typeof payload.email !== 'string') return deny()
    return { email: payload.email }
  } catch {
    return deny()
  }
}

function deny(): never {
  setResponseStatus(403)
  throw new Error('Forbidden: this request did not come through Cloudflare Access.')
}
