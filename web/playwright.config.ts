import { defineConfig, devices } from '@playwright/test'
import { SITE_PORT } from './e2e/settings.ts'

// Browser tests, run against the tests' build (`bun run build:test`) served on
// this machine. The desktop size is the one Liz's layouts were made for.
const desktop = { viewport: { width: 1500, height: 860 } }
const site = `http://localhost:${SITE_PORT}`

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // No retries: a test that passes only sometimes is a problem to look at.
  retries: 0,
  reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './e2e/access-server.ts',
  use: { baseURL: site, trace: 'retain-on-failure' },
  webServer: {
    // Vite is started through Node because stopping its own launcher on Windows
    // leaves the server running, and a later run would test an old build.
    command: `node e2e/seed.ts && node node_modules/vite/bin/vite.js preview --mode test --port ${SITE_PORT} --strictPort`,
    url: site,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], ...desktop } },
    { name: 'chromium-phone', use: devices['Pixel 7'] },
    { name: 'webkit-desktop', use: { ...devices['Desktop Safari'], ...desktop } },
    { name: 'webkit-phone', use: devices['iPhone 15'] },
  ],
})
