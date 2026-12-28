import { expect, test } from 'vitest'
import config from './cloudflare.config.ts'

type Settings = { name: string; domains: unknown[]; triggers?: unknown[]; env: Record<string, { value?: unknown }> }
function worker(ctx: { mode: string; isPreview: boolean }): Settings {
  return (config as unknown as (ctx: object) => { worker: Settings })(ctx).worker
}
const trusts = (settings: Settings) => settings.env.ACCESS_TEAM_DOMAIN?.value

test.each([
  { mode: 'production', isPreview: false },
  { mode: 'production', isPreview: true },
  { mode: 'development', isPreview: false },
])('$mode (preview: $isPreview) trusts only Cloudflare Access', (ctx) => {
  expect(trusts(worker(ctx))).toBe('https://lizwood.cloudflareaccess.com')
})

test('the test Worker could not take the place of the live one', () => {
  const settings = worker({ mode: 'test', isPreview: false })
  expect(settings.name).not.toBe(worker({ mode: 'production', isPreview: false }).name)
  expect(settings.domains).toEqual([])
})

test('every deployment keeps its backups in a bucket of their own, never with the public files', () => {
  const buckets = [
    { mode: 'production', isPreview: false },
    { mode: 'production', isPreview: true },
    { mode: 'test', isPreview: false },
  ].map((ctx) => {
    const { MEDIA, BACKUPS } = worker(ctx).env as unknown as Record<string, { name: string }>
    return [MEDIA?.name, BACKUPS?.name]
  })
  expect(buckets).toEqual([
    ['lizwood-media', 'lizwood-backups'],
    ['lizwood-preview-media', 'lizwood-preview-backups'],
    ['lizwood-test-media', 'lizwood-test-backups'],
  ])
})

test('the daily job runs in production only: Cloudflare refuses a Preview that has one', () => {
  expect(worker({ mode: 'production', isPreview: false }).triggers).toHaveLength(1)
  expect(worker({ mode: 'production', isPreview: true }).triggers).toBeUndefined()
})

test('a Preview is never built in test mode', () => {
  expect(() => worker({ mode: 'test', isPreview: true })).toThrow('Refusing')
})
