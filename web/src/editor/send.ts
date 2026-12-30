import type { Refused } from '../server/change-draft.ts'
import type { Begun, Part, Uploaded } from '../server/upload.ts'
import { PART } from './accepted.ts'
import type { Chosen } from './picture.ts'

// Sends a file to the bucket as it is: a picture in one go, and a video in
// parts (src/server/upload.ts).

/** Hears how much has gone, from 0 to 1. */
type OnShare = (share: number) => void
/** Throws if it did not arrive. */
type Put = (address: string, body: Blob | string | null, type: string, onShare?: OnShare) => Promise<unknown>

/** Videos that stopped on the way, with what has arrived of each. */
const halfway = new WeakMap<Chosen, { upload: string; etags: string[] }>()

/** Throws if it did not arrive. Sending the same `Chosen` again goes on from there, and never makes a second file. */
export async function send(chosen: Chosen, onShare: OnShare, put: Put = putByRequest): Promise<Uploaded | Refused> {
  const { id, file, width, height, visible } = chosen
  const address = `/edit/files/${id}`
  const about = new URLSearchParams({ name: file.name, width: String(width), height: String(height), ...(visible && { visible }) })
  if (chosen.kind === 'image') return (await put(`${address}?${about}`, file, file.type, onShare)) as Uploaded | Refused

  let sent = halfway.get(chosen)
  if (!sent) {
    const begun = (await put(`${address}?${about}`, null, file.type)) as Begun | Uploaded | Refused
    if (!('upload' in begun)) return begun
    sent = { upload: begun.upload, etags: [] }
  }
  // If not even one more part arrives, the next try starts afresh.
  halfway.delete(chosen)
  const upload = new URLSearchParams({ upload: sent.upload })
  for (let start = sent.etags.length * PART; start < file.size; start += PART) {
    const part = file.slice(start, start + PART)
    const answer = (await put(`${address}/${sent.etags.length + 1}?${upload}`, part, file.type, (share) =>
      onShare((start + share * part.size) / file.size),
    )) as Part | Refused
    if ('refused' in answer) return answer
    sent.etags.push(answer.etag)
    halfway.set(chosen, sent)
  }
  return (await put(`${address}/done?${upload}`, JSON.stringify(sent.etags), 'application/json')) as Uploaded | Refused
}

const putByRequest: Put = (address, body, type, onShare) =>
  new Promise((resolve, reject) => {
    const lost = () => reject(new Error('It did not arrive.'))
    // fetch() can't say how far it is.
    const request = new XMLHttpRequest()
    request.open('PUT', address)
    request.setRequestHeader('content-type', type)
    request.responseType = 'json'
    if (onShare) request.upload.onprogress = ({ loaded, total }) => onShare(loaded / total)
    request.onerror = lost
    // Anything else is no answer of the site's: a page to sign in on, for instance.
    request.onload = () => (request.status === 200 && request.response ? resolve(request.response) : lost())
    request.send(body)
  })
