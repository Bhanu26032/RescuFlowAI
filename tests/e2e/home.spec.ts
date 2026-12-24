import { test, expect } from "@playwright/test";
test("Next customer API rejects anonymous reads without storing responses", async ({
  request,
}) => {
  const res = await request.get("/api/customer", {
    headers: { "x-rescue-chat": "1" },
  });
  expect(res.status()).toBe(401);
  expect(res.headers()["cache-control"]).toContain("no-store");
});
for (const width of [375, 1280]) {
  test("root opens the Ops Console at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ops Console");
    await expect(page).toHaveURL(/\/$/);
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const response = await page.request.get("/api/health");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ application: "ok" });
  });
}
