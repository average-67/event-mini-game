import { defineConfig, devices } from '@playwright/test'

const PORT = 8390 // its own server and an empty database, so a running game is never touched

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 6,
  timeout: 90_000,
  use: { baseURL: `http://localhost:${PORT}`, channel: 'chrome', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] }, grepInvert: /@desktop/ },
  ],
  webServer: {
    command: `uv run offmeta serve --port ${PORT}`,
    cwd: '..',
    env: { OFFMETA_DB: ':memory:' },
    url: `http://localhost:${PORT}/api/health`,
  },
})
