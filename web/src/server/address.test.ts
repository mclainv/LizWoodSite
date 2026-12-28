import { expect, test } from 'vitest'
import { slugFrom } from './address.ts'

test.each([
  ["Night's Garden", 'nights-garden'],
  ['Liz’s 2nd Show', 'lizs-2nd-show'],
  ['  Glass — Harbor!! ', 'glass-harbor'],
  ['Café Crème', 'cafe-creme'],
  ['Man + Skirt / 2024', 'man-skirt-2024'],
  ['★ ★', 'project'],
])('%s is at %s', (name, slug) => {
  expect(slugFrom(name)).toBe(slug)
})
