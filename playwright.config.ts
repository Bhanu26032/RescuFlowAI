import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3210";
export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL, channel: process.env.BROWSER_CHANNEL || undefined },
  webServer: {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3210",
    url: baseURL + "/api/health",
    reuseExistingServer: false,
    timeout: 120000,
    env: {
      NODE_ENV: "development",
      APP_BASE_URL: baseURL, ENABLE_SANDBOX_DESK: "false", ENABLE_EVAL_API: "false",
      WORKER_POLLING: "false", RF_RUNTIME: "", DATABASE_URL: "", TMS_API_KEY: "",
    },
  },
});
