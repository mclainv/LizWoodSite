// Fetches the newest published copy for the next build:
//   node build/fetch-copy.ts             production's
//   node build/fetch-copy.ts --preview   the Previews'
import { onCloudflare } from './cloudflare.ts'
import { COPY_FILES, fetchCopy } from './copy-file.ts'
import { databases } from './databases.ts'

const { name, id } = process.argv.includes('--preview') ? databases.preview : databases.production
console.log(`Building from published copy ${await fetchCopy(onCloudflare(id), COPY_FILES.real)} in ${name}.`)
