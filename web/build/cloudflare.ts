import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Row, RunBatch } from '../src/server/database.ts'

const web = resolve(import.meta.dirname, '..')

type Options = { env?: Record<string, string>; capture?: boolean }

/**
 * Runs Cloudflare's CLI. Started through Node, so it works the same on Windows.
 * With no one to answer, it goes ahead rather than asking: a migration turned
 * down there would still count as a success here.
 */
export function cf(args: string[], { env = {}, capture = false }: Options = {}): string {
  const folder = join(web, 'node_modules/cf')
  const { bin } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { bin: string | { cf: string } }
  const result = spawnSync(process.execPath, [join(folder, typeof bin === 'string' ? bin : bin.cf), ...args], {
    cwd: web,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', capture ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit'],
  })
  if (result.status !== 0) {
    const reasons = [result.error?.message, result.signal, result.stderr, result.stdout]
    throw new Error([`cf ${args.slice(0, 3).join(' ')} failed.`, ...reasons.filter(Boolean)].join(' '))
  }
  return result.stdout ?? ''
}

/**
 * The key for the databases. Cloudflare's builds deploy with a key that can't
 * reach D1, so they carry a second one that can reach nothing else. On a
 * developer's machine it is absent, and `cf` uses its own login.
 */
export function databaseKey(): Record<string, string> {
  const key = process.env.D1_BUILD_TOKEN
  return key ? { CLOUDFLARE_API_TOKEN: key } : {}
}

/** Reaches a database on Cloudflare from outside a Worker. */
export const onCloudflare =
  (databaseId: string): RunBatch =>
  (statements) => {
    const batch = statements.map(({ sql, params = [] }) => ({ sql, params }))
    const answer = cf(['d1', 'query', databaseId, '--body', JSON.stringify({ batch })], { env: databaseKey(), capture: true })
    return Promise.resolve((JSON.parse(answer) as { results: Row[] }[]).map(({ results }) => results))
  }
