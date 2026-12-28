import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

// Two kinds of test, told apart by file name:
//   *.worker.test.ts  runs inside Cloudflare's local runtime, with the bindings
//                     that cloudflare.config.ts gives the `test` mode.
//   *.test.ts         runs in Node.
const WORKER_TESTS = '**/*.worker.test.ts'

export default defineConfig(async () => ({
  test: {
    projects: [
      {
        test: {
          name: 'node',
          include: ['{src,build,test-site,carry-over}/**/*.test.ts', '*.test.ts'],
          exclude: [WORKER_TESTS],
        },
      },
      {
        plugins: [
          cloudflareTest({
            config: true,
            miniflare: { bindings: { MIGRATIONS: await readD1Migrations('migrations') } },
          }),
        ],
        test: { name: 'worker', include: [`src/${WORKER_TESTS}`] },
      },
    ],
  },
}))
