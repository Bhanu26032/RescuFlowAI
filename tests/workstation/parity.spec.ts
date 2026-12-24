import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test("verified pilot and synthetic checks stay separate across views", async ({ page, baseURL }) => {
  test.skip(process.env.RESCUE_VERIFY_PILOT !== "1", "Requires the audited private pilot workstation.");
  const pilot = readFileSync("pilot/ndr_events.jsonl", "utf8").trim().split(/\r?\n/).map((line) => JSON.parse(line));
  const uniqueShipments = new Set(pilot.map((row) => row.awb)).size;
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Needs attention" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Failure reasons" })).toHaveCount(0);
  await expect(page.locator(".note", { hasText: "Original pilot cohort" })).toBeVisible();
  const headers = { origin: baseURL!, "x-rescue-ops": "1" };
  const lookup = async (screen: string, recordedChecks = false) => {
    const reply = await page.request.post("/api/ops", {
      headers, data: { command: "view", filters: {}, screen, recordedChecks },
    });
    expect(reply.ok()).toBe(true);
    return reply.json();
  };
  const overview = await lookup("overview");
  const analytics = await lookup("analytics");
  expect(overview.stats.reports).toBe(pilot.length);
  expect(overview.stats.shipments).toBe(uniqueShipments);
  expect(analytics.stats).toEqual(overview.stats);
  const checks = await lookup("overview", true);
  expect(checks.stats.reports).toBeGreaterThan(0);
  expect((await lookup("analytics", true)).stats.reports).toBe(checks.stats.reports);
  expect((await lookup("shipments", true)).rows[0].total).toBe(checks.stats.reports);
  const shipments = (await lookup("shipments")).rows[0].total;
  const conversations = (await lookup("inbox")).rows[0].total;
  expect((await lookup("system")).health.ai).toBe("Local TF-IDF");
  await page.getByRole("link", { name: "Analytics", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Failure reasons" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Needs attention" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Volume & response" })).toBeVisible();
  const { reports, outreach, contacted, resolved } = overview.stats;
  console.log({ reports, uniqueShipments, shipments, conversations, outreach, contacted, resolved, checks: checks.stats.reports });
});

test("shared workstation opens the full desk and private evaluation without operator login", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Ops Console" })).toBeVisible();
  await expect(page.locator(".kpis")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Operator access" })).toHaveCount(0);

  for (const [section, element] of [
    ["Shipments", "tbody tr"],
    ["Inbox", ".thread"],
    ["Brands", "main .panel"],
    ["Analytics", ".kpis"],
  ]) {
    await page.getByRole("link", { name: section, exact: true }).click();
    await expect(page.locator(element).first()).toBeVisible();
  }
  await page.getByRole("link", { name: "System health" }).click();
  await expect(page.getByText("PostgreSQL", { exact: true })).toBeVisible();
  const workerStatus = page.locator(".fact").filter({ has: page.getByText("Worker", { exact: true }) }).locator("strong");
  await expect(workerStatus).toHaveText(/^(Available|Stale|Unavailable)$/);
  await page.getByRole("link", { name: "Evaluation" }).click();
  await expect(page.getByRole("heading", { name: "Evaluation history" })).toBeVisible();
  const options = page.getByRole("combobox", { name: /Recorded runs/ }).locator("option");
  await expect(options.first()).toBeAttached();
  const runs = await options.count();
  const genuine = await options.filter({ hasText: /genuine.*completed/ }).count();
  expect(genuine).toBeGreaterThan(0);
  console.log(`Stored evaluation runs visible: ${runs}; genuine completed: ${genuine}`);
});

test("workstation rejects cross-origin Ops and uninvited customer access", async ({ request }) => {
  const denied = await request.post("/api/ops", {
    headers: { origin: "https://example.invalid", "x-rescue-ops": "1" },
    data: { command: "view", screen: "overview", filters: {} },
  });
  expect(denied.status()).toBe(403);
  expect((await request.get("/api/customer", { headers: { "x-rescue-chat": "1" } })).status()).toBe(401);
  expect((await request.get("/api/health/ready")).status()).toBe(200);
});
