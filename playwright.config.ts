import { defineConfig, devices } from "@playwright/test";

const PORT = 3123;

export default defineConfig({
  testDir: "./e2e",
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Fast timers only take effect outside production (see src/lib/timing.ts).
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/api/today`,
    timeout: 180_000,
    reuseExistingServer: false,
    env: { FATHOM_FAST_TIMERS: "1", NODE_ENV: "development" },
  },
});
