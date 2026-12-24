import { defineConfig, devices } from "@playwright/test"

// The tests create throwaway users in the Supabase dev project, so they need .env.local.
process.loadEnvFile(".env.local")

// E2E_PORT lets the tests run while `npm run dev` keeps port 3000.
const PORT = Number(process.env.E2E_PORT ?? 3000)
const baseURL = `http://localhost:${PORT}`
const FAKE_ANTHROPIC_PORT = PORT + 998
const FAKE_ANTHROPIC = `http://localhost:${FAKE_ANTHROPIC_PORT}`

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      // Stands in for the Anthropic API, so AI tests need no key and cost nothing.
      command: `node tests/support/fake-anthropic.mjs`,
      url: FAKE_ANTHROPIC,
      reuseExistingServer: !process.env.CI,
      env: { FAKE_ANTHROPIC_PORT: String(FAKE_ANTHROPIC_PORT) },
    },
    {
      // Production build: realistic and avoids dev-mode compile delays.
      command: `npm run build && npm run start -- -p ${PORT}`,
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: { ANTHROPIC_BASE_URL: FAKE_ANTHROPIC, ANTHROPIC_API_KEY: "test" },
    },
  ],
})
