import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { checkPass } from './pass'

// Cloudflare Access signs each pass with a key it publishes at the team's
// address. Here the test holds that key, and answers for that address.
const access = await generateKeyPair('RS256', { extractable: true })
const stranger = await generateKeyPair('RS256')

const settings = { teamDomain: 'https://team.example', audience: 'the-editor' }

beforeEach(async () => {
  const published = { ...(await exportJWK(access.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' }
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = input instanceof Request ? input.url : String(input)
    if (url !== 'https://team.example/cdn-cgi/access/certs') throw new Error(`Unexpected request to ${url}`)
    return Response.json({ keys: [published] })
  })
})
afterEach(() => vi.restoreAllMocks())

function pass(change: { issuer?: string; audience?: string; expires?: string; key?: CryptoKey; claims?: object } = {}) {
  return new SignJWT({ email: 'liz@example.com', ...change.claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(change.issuer ?? 'https://team.example')
    .setAudience(change.audience ?? 'the-editor')
    .setIssuedAt()
    .setExpirationTime(change.expires ?? '5m')
    .sign(change.key ?? access.privateKey)
}

test('a good pass names the person it was issued to', async () => {
  expect(await checkPass(await pass(), settings)).toEqual({ email: 'liz@example.com' })
})

test('a missing pass is refused', async () => {
  await expect(checkPass(undefined, settings)).rejects.toThrow('no Access token')
})

test('an expired pass is refused', async () => {
  await expect(checkPass(await pass({ expires: '-1m' }), settings)).rejects.toThrow(/"exp"/)
})

test('a pass signed by anyone else is refused', async () => {
  await expect(checkPass(await pass({ key: stranger.privateKey }), settings)).rejects.toThrow(/signature/)
})

test('a pass for another application is refused', async () => {
  await expect(checkPass(await pass({ audience: 'another-app' }), settings)).rejects.toThrow(/"aud"/)
})

test('a pass from another team is refused', async () => {
  await expect(checkPass(await pass({ issuer: 'https://other.example' }), settings)).rejects.toThrow(/"iss"/)
})

test('a pass that names nobody is refused', async () => {
  await expect(checkPass(await pass({ claims: { email: undefined } }), settings)).rejects.toThrow('no email')
})

test('every pass is refused while the deployment names no application', async () => {
  await expect(checkPass(await pass({ audience: '' }), { ...settings, audience: '' })).rejects.toThrow('ACCESS_AUD')
})
