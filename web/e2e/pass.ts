import { SignJWT, generateKeyPair, importJWK, type JWK } from 'jose'

/** The header Cloudflare Access adds to a signed-in person's requests. */
export async function signedIn(change: { expires?: string } = {}) {
  const key = await importJWK(JSON.parse(process.env.TEST_ACCESS_KEY!) as JWK, 'RS256')
  return header(key, change.expires)
}

/** The same header, signed by someone else. */
export async function forged() {
  return header((await generateKeyPair('RS256')).privateKey)
}

async function header(key: Parameters<SignJWT['sign']>[0], expires = '5m') {
  const pass = await new SignJWT({ email: 'liz@example.com' })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuer('http://127.0.0.1:4599')
    .setAudience('test-audience')
    .setIssuedAt()
    .setExpirationTime(expires)
    .sign(key)
  return { 'cf-access-jwt-assertion': pass }
}
