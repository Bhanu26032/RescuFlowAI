import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:3211";
export default defineConfig({
  testDir: "tests/customer",
  workers: 1,
  timeout: 30000,
  expect: { timeout: 7000 },
  use: {
    baseURL,
    channel: process.env.BROWSER_CHANNEL ?? "msedge",
    trace: "off",
  },
  webServer: { command: "npm run demo", url: baseURL, timeout: 90000 },
});
