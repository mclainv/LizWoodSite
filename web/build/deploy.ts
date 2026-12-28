// Builds the site from the newest published copy and sends it out:
//   node build/deploy.ts             to production
//   node build/deploy.ts --preview   to the current branch's Preview
// Cloudflare runs this for every push. The database is changed last thing
// before the deploy, so a build that fails changes nothing.
import { cf, databaseKey, onCloudflare } from './cloudflare.ts'
import { COPY_FILES, fetchCopy } from './copy-file.ts'
import { databases } from './databases.ts'

if (process.env.SITE) throw new Error(`Refusing to deploy with SITE=${process.env.SITE}: that is for the test site only.`)

const preview = process.argv.includes('--preview')
const { name, id } = preview ? databases.preview : databases.production

console.log(`Building from published copy ${await fetchCopy(onCloudflare(id), COPY_FILES.real)} in ${name}.`)
cf(['build'], { env: { CLOUDFLARE_PREVIEW_BUILD: String(preview) } })
cf(['d1', 'migrations', 'apply', id], { env: databaseKey() })
cf([...(preview ? ['previews', 'deploy'] : ['deploy']), '--prebuilt'], { env: { CLOUDFLARE_PREVIEW_BUILD: String(preview) } })
