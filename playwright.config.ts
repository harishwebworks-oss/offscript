import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a production build. Without Supabase credentials they cover
 * the unconfigured deployment (setup checklist, PWA assets, security headers, API guards);
 * with E2E_SUPABASE=1 and a configured .env they also cover sign-in flows (see docs/TESTING.md).
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  use: {
    baseURL: "http://localhost:3200",
    launchOptions: process.env.PLAYWRIGHT_CHROME ? { executablePath: process.env.PLAYWRIGHT_CHROME } : {},
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: { command: "npx next start -p 3200", url: "http://localhost:3200/offline", reuseExistingServer: false, timeout: 60_000 },
});
