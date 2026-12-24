import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/workstation",
  workers: 1,
  retries: 0,
  use: {
    baseURL: `http://127.0.0.1:${process.env.RESCUE_WORKSTATION_PORT ?? "3215"}`,
    channel: process.env.BROWSER_CHANNEL ?? "msedge",
    trace: "off",
    screenshot: "off",
    video: "off",
  },
});
