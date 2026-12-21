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
  test("foundation at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "RescueFlow AI" }),
    ).toBeVisible();
    await expect(page.getByRole("heading")).toHaveText(
      "Every failed delivery deserves a second chance.",
    );
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const response = await page.request.get("/api/health");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ application: "ok" });
  });
}
