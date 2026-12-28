import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import sharp from 'sharp'
import type { OldSite, StoredFile } from './draft-from.ts'

/** Cells along the longer side of a map of where a picture is visible. */
const CELLS = 64
/** Out of 255. Anything fainter counts as see-through. */
const VISIBLE = 40

/** The old site's files, found whatever the letter case, as its host does. */
export function oldFiles(folder: string) {
  const byName = new Map(
    readdirSync(folder, { recursive: true, encoding: 'utf8' })
      .map((name) => name.replaceAll('\\', '/'))
      .map((name) => [name.toLowerCase(), name]),
  )
  return {
    names: [...byName.values()],
    at(path: string): string {
      const name = byName.get(path.replace(/^\//, '').toLowerCase())
      if (name === undefined) throw new Error(`There is no ${path} in ${folder}.`)
      return join(folder, name)
    },
  }
}

/** Every Project folder, with its Gallery in the order the old site shows it. */
export function oldProjects(names: string[]): OldSite['projects'] {
  const inFolders = names.filter((name) => /^projects\/[^/]+\/[^/]+\/[^/]+\.\w+$/.test(name)).sort()
  const folders = [...new Set(inFolders.map((name) => name.split('/').slice(1, 3).join('/')))]
  return folders.map((folder) => {
    const files = inFolders.filter((name) => name.startsWith(`projects/${folder}/`))
    const descriptions = files.filter((name) => /description/i.test(name))
    if (descriptions.length !== 1) throw new Error(`${folder} has ${descriptions.length} Descriptions.`)
    return {
      folder,
      title: `sidebar/${folder}.png`,
      description: descriptions[0]!,
      gallery: files.filter((name) => !descriptions.includes(name)),
    }
  })
}

/**
 * A file as the Draft stores it. Its key ends in a fingerprint of its content,
 * so a key never means two different files and identical files share one.
 */
export async function storedFile(path: string, isItem: boolean): Promise<StoredFile> {
  const content = readFileSync(path)
  const id = createHash('sha256').update(content).digest('hex').slice(0, 12)
  const extension = extname(path).toLowerCase()
  const name = relative(join(path, '..'), path).slice(0, -extension.length).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const file = `${name}-${id}${extension}`
  if (extension === '.mp4') return { id, file, kind: 'video', ...videoSize(content), visible: null }
  const { width, height, hasAlpha } = await sharp(content).metadata()
  return { id, file, kind: 'image', width, height, visible: isItem && hasAlpha ? await visibleCells(content, width, height) : null }
}

/** The size in an MP4's track header: the first one with a picture. */
function videoSize(content: Buffer): { width: number; height: number } {
  for (let at = content.indexOf('tkhd'); at !== -1; at = content.indexOf('tkhd', at + 4)) {
    // `at` is the box's name, after its 4-byte length. Width and height are its last 8 bytes, in 16.16 fixed point.
    const end = at - 4 + content.readUInt32BE(at - 4)
    const [width, height] = [content.readUInt32BE(end - 8) >>> 16, content.readUInt32BE(end - 4) >>> 16]
    if (width > 0 && height > 0) return { width, height }
  }
  throw new Error('A video without a size.')
}

/** The `visible` column of the media table. Null if no cell is see-through. */
export async function visibleCells(content: Buffer, width: number, height: number): Promise<string | null> {
  const alpha = await sharp(content).ensureAlpha().extractChannel(3).raw().toBuffer()
  const scale = CELLS / Math.max(width, height)
  const [w, h] = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))]
  const seen = new Uint8Array(w * h)
  for (let y = 0; y < height; y++) {
    const row = Math.min(h - 1, Math.floor((y * h) / height)) * w
    for (let x = 0; x < width; x++) {
      if (alpha[y * width + x]! > VISIBLE) seen[row + Math.min(w - 1, Math.floor((x * w) / width))] = 1
    }
  }
  if (seen.every(Boolean)) return null
  const cells = new Uint8Array(Math.ceil(seen.length / 8))
  seen.forEach((bit, i) => (cells[i >> 3]! |= bit << (7 - (i & 7))))
  return JSON.stringify({ w, h, cells: Buffer.from(cells).toString('base64') })
}

export const contentType = (file: string): string => {
  const type = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.mp4': 'video/mp4' }[extname(file)]
  if (!type) throw new Error(`No content type for ${file}.`)
  return type
}

export const megabytes = (paths: string[]) => paths.filter(existsSync).reduce((sum, path) => sum + statSync(path).size, 0) / 2 ** 20
