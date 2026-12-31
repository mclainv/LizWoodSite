import { expect, test } from 'vitest'
import { inPreview, isPreview } from './address.ts'

const url = (path: string) => new URL(path, 'https://lizwood.world')

test.each([
  ['/', '/edit/preview'],
  ['/puppets', '/edit/preview/puppets'],
  ["/puppets/night's-garden?a=1#b", "/edit/preview/puppets/night's-garden?a=1#b"],
])('the page %s is at %s', (page, address) => {
  expect(inPreview.output({ url: url(page) })).toEqual(url(address))
  expect(inPreview.input({ url: url(address) })).toEqual(url(page))
})

test('nothing else of the Editor is the preview', () => {
  expect(['/edit/preview', '/edit/preview/puppets'].map(isPreview)).toEqual([true, true])
  expect(['/', '/edit', '/edit/files/1', '/edit/previews'].map(isPreview)).toEqual([false, false, false, false])
})
