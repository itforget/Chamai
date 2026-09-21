import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile(".env");
const dbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(dbUrl).hostname))
  throw new Error("E2E exige Supabase local; nunca execute contra produção.");

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command:
      "npm run build && npm run start -- --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      CHAMAI_E2E: "1",
      SITE_URL: "http://127.0.0.1:3100",
      RESEND_API_KEY: "",
      STRIPE_SECRET_KEY: "",
      STRIPE_WEBHOOK_SECRET: "",
      STRIPE_PROFESSIONAL_PRICE_ID: "",
      NOTIFICATIONS_CRON_SECRET: "",
    },
  },
});
