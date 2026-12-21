import { test, expect } from "@playwright/test";
for (const width of [375,1280]) {
  test("foundation at " + width, async ({page}) => {
    await page.setViewportSize({width,height:800});
    await page.goto("/");
    await expect(page.getByText(/Development foundation/)).toBeVisible();
    await expect(page.getByRole("heading")).toContainText("failed deliveries");
    expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(width);
    const response = await page.request.get("/api/health");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({application:"ok"});
  });
}
