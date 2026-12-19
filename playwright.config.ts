import { defineConfig, devices } from "@playwright/test";

// Load .env.local so tests can reach Supabase (secret key stays local).
try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local (e.g. CI); tests that need Supabase will skip
}

const PORT = Number(process.env.PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  // More at once makes the phones so slow that tests time out.
  workers: 4,
  retries: 0,
  reporter: "list",
  // The database is in Mumbai and the first requests are cold.
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "mobile-chrome", use: { ...devices["Pixel 7"] } }],
  // Against a deployed URL (E2E_BASE_URL) no local server is started.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run build && npm run start -- --port ${PORT}`,
        url: `http://localhost:${PORT}/en`,
        reuseExistingServer: true,
        timeout: 300_000,
        // Show the email form so its pages are covered. No email is sent.
        env: {
          NEXT_PUBLIC_EMAIL_LINK_ENABLED: "true",
          NEXT_PUBLIC_CONTACT_EMAIL: "privacy@example.com",
        },
      },
});
