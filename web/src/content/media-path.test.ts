import { expect, test } from 'vitest'
import { sized } from './media-path.ts'

const at = (width: number, file: string) => `/cdn-cgi/image/width=${width},quality=75,format=auto,onerror=redirect/media/${file}`

test('a large photo is offered in each width, never at its full size', () => {
  expect(sized({ file: 'pole.jpg', width: 6095, height: 4042 }, '20vw')).toEqual({
    src: at(960, 'pole.jpg'),
    srcSet: [
      `${at(120, 'pole.jpg')} 120w`,
      `${at(240, 'pole.jpg')} 240w`,
      `${at(480, 'pole.jpg')} 480w`,
      `${at(960, 'pole.jpg')} 960w`,
      `${at(1920, 'pole.jpg')} 1920w`,
    ].join(', '),
    sizes: '20vw',
    width: 6095,
    height: 4042,
  })
})

test('a picture is never said to be wider than it is', () => {
  // Cloudflare doesn't enlarge: asked for 960, it sends the 878 there are.
  expect(sized({ file: 'words.png', width: 878, height: 361 }, '20vw')).toMatchObject({
    src: at(960, 'words.png'),
    srcSet: `${at(120, 'words.png')} 120w, ${at(240, 'words.png')} 240w, ${at(480, 'words.png')} 480w, ${at(960, 'words.png')} 878w`,
  })
  expect(sized({ file: 'star.png', width: 90, height: 90 }, '20vw')).toMatchObject({
    src: at(120, 'star.png'),
    srcSet: `${at(120, 'star.png')} 90w`,
  })
  expect(sized({ file: 'exact.png', width: 240, height: 90 }, '20vw').srcSet).toBe(`${at(120, 'exact.png')} 120w, ${at(240, 'exact.png')} 240w`)
})

test('a file name with a space, a comma or an apostrophe stays one address', () => {
  // In a srcset, spaces and commas separate the choices.
  expect(sized({ file: "night's garden/one, two.png", width: 100, height: 100 }, '20vw').srcSet).toBe(
    `${at(120, "night's%20garden/one%2C%20two.png")} 100w`,
  )
})
