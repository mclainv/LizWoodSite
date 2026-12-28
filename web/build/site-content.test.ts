import { expect, test } from 'vitest'
import { redirectRules } from './site-content.ts'

test('an old address forwards with or without a slash at its end', () => {
  expect(redirectRules([{ from: '/music/moths', to: '/puppets/moths' }])).toBe(
    '/music/moths /puppets/moths 302\n/music/moths/ /puppets/moths 302\n',
  )
})

test('an apostrophe forwards however the browser sends it', () => {
  expect(redirectRules([{ from: "/puppets/night's", to: '/puppets/night' }]).split('\n')).toEqual([
    "/puppets/night's /puppets/night 302",
    "/puppets/night's/ /puppets/night 302",
    '/puppets/night%27s /puppets/night 302',
    '/puppets/night%27s/ /puppets/night 302',
    '',
  ])
})
