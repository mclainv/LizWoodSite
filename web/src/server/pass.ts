import { createRemoteJWKSet, jwtVerify } from 'jose'

export type EditorIdentity = { email: string }

/** Whose passes to trust, and which application they must be for. */
export type PassSettings = { teamDomain: string; audience: string }

const keysByTeam = new Map<string, ReturnType<typeof createRemoteJWKSet>>()

/**
 * Checks a pass signed by Cloudflare Access and says who it was issued to.
 * Throws, with the reason, for anything but a good pass.
 */
export async function checkPass(pass: string | undefined, settings: PassSettings): Promise<EditorIdentity> {
  if (!pass) throw new Error('no Access token on the request')
  if (!settings.audience) throw new Error('ACCESS_AUD is not set for this deployment')

  let keys = keysByTeam.get(settings.teamDomain)
  if (!keys) {
    keys = createRemoteJWKSet(new URL(`${settings.teamDomain}/cdn-cgi/access/certs`))
    keysByTeam.set(settings.teamDomain, keys)
  }
  const { payload } = await jwtVerify(pass, keys, {
    issuer: settings.teamDomain,
    audience: settings.audience,
  })
  if (typeof payload.email !== 'string') throw new Error('the Access token carries no email')
  return { email: payload.email }
}
