// Stands in for Cloudflare Access during the browser tests: makes a throwaway
// key, and publishes its public half where the tests' build looks for it
// (cloudflare.config.ts, `test` mode). Nothing is saved, and no other build
// looks here.
import { createServer } from 'node:http'
import { exportJWK, generateKeyPair } from 'jose'

export default async function accessServer() {
  const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true })
  const keys = [{ ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256', use: 'sig' }]
  // The test processes are started after this, and inherit it (e2e/pass.ts).
  process.env.TEST_ACCESS_KEY = JSON.stringify(await exportJWK(privateKey))

  const server = createServer((request, response) => {
    const found = request.url === '/cdn-cgi/access/certs'
    response.writeHead(found ? 200 : 404, { 'content-type': 'application/json' })
    response.end(JSON.stringify(found ? { keys } : {}))
  })
  await new Promise<void>((ready, failed) => {
    server.once('error', failed)
    server.listen(4599, '127.0.0.1', ready)
  })
  return () => new Promise<void>((closed) => server.close(() => closed()))
}
