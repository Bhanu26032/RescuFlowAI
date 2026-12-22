import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const shot = async (p: Page, name: string) =>
  p.screenshot({
    path: "private/screenshots/ops-" + name + ".png",
    fullPage: true,
  });
async function login(p: Page, role = "administrator") {
  await p.goto("/login");
  await shot(p, "login");
  const user = JSON.parse(readFileSync("private/browser/desk.json", "utf8"))[
    role
  ];
  await p.getByLabel("Operator login").fill(user.login);
  await p.getByLabel("Password").fill(user.password);
  await p.keyboard.press("Enter");
  await expect(p.locator(".kpis")).toBeVisible();
}
async function customer(p: Page, key: string) {
  const launcher = await p.context().newPage();
  await launcher.goto(pathToFileURL("private/browser/open.html").href);
  const [chat] = await Promise.all([
    p.context().waitForEvent("page"),
    launcher.getByText(key, { exact: true }).click(),
  ]);
  await expect(chat.locator("article").first()).toBeVisible();
  await expect(chat).toHaveURL(/\/chat$/);
  return chat;
}
test("operations authentication, role and logout", async ({ page: p }) => {
  await p.goto("/ops");
  await expect(p).toHaveURL(/\/login$/);
  await login(p, "operator");
  await p.goto("/ops/brands");
  await expect(p.getByLabel("Tone").first()).toBeDisabled();
  await p.getByText("Sign out").click();
  await expect(p).toHaveURL(/\/login$/);
  await p.goto("/ops");
  await expect(p).toHaveURL(/\/login$/);
});
test("operations overview, filters, queue, timeline, analytics and health", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1440, height: 950 });
  await login(p);
  await expect(p.getByText("Confirmed rescued")).toBeVisible();
  await shot(p, "overview");
  await p.goto("/ops/shipments");
  await expect(p.locator("tbody tr").first()).toBeVisible();
  await shot(p, "shipments");
  await p
    .getByRole("combobox", { name: "Reason", exact: true })
    .selectOption("ADDRESS_ISSUE");
  await p.getByText("Apply filters").click();
  await expect(p.locator("tbody tr")).toHaveCount(2);
  await shot(p, "filtered");
  await p.locator("tbody button").first().click();
  await expect(p.locator(".timeline li").first()).toBeVisible();
  await shot(p, "detail");
  await p
    .locator(".timeline")
    .screenshot({ path: "private/screenshots/ops-timeline.png" });
  await p.goto("/ops/priority");
  await expect(
    p.getByText("Uncertain write", { exact: false }).first(),
  ).toBeVisible();
  await shot(p, "priority");
  for (const [screen, heading] of [
    ["analytics", "Resolution outcomes"],
    ["brands", "Parcel Studio"],
    ["system", "Last completed feed cycle"],
  ]) {
    await p.goto("/ops/" + screen);
    await expect(p.getByText(heading, { exact: false }).first()).toBeVisible();
    await shot(p, screen);
  }
});
test("operations sync, takeover, safe rendering, operator reply and STOP", async ({
  page: p,
}) => {
  await login(p);
  const chat = await customer(p, "sync");
  await chat.locator("textarea").fill("<b>hello</b>");
  await chat.keyboard.press("Enter");
  await expect(chat.locator(".customer")).toHaveCount(1);
  await chat.getByRole("button", { name: "Talk to a person" }).first().click();
  await expect(chat.locator(".notice")).toContainText("requested");
  await p.bringToFront();
  await p.goto("/ops/inbox");
  await p.locator(".thread").filter({ hasText: "sync-" }).first().click();
  await expect(p.getByText("Take ownership")).toBeVisible();
  await shot(p, "inbox");
  p.on("dialog", (d) => d.accept());
  await p.getByText("Take ownership").click();
  await expect(p.getByText("Send reply")).toBeVisible();
  await shot(p, "takeover");
  await p.getByText("Review messages").click();
  await expect(p.locator(".transcript")).toContainText("<b>hello</b>");
  await expect(p.locator(".transcript p b")).toHaveCount(0);
  await p.getByLabel("Operator message").fill("I can help with your parcel.");
  await p.getByText("Send reply").click();
  await chat.bringToFront();
  await expect(chat.locator(".operator")).toContainText(
    "help with your parcel",
  );
  await shot(chat, "sync-customer");
  await p.bringToFront();
  await expect(p.locator(".transcript")).toContainText("help with your parcel");
  await shot(p, "sync-desk");
  await chat.bringToFront();
  await chat.locator("textarea").fill("STOP");
  await chat.keyboard.press("Enter");
  await expect(chat.locator(".notice")).toContainText("stopped");
  await p.bringToFront();
  await expect(p.locator(".case .pill")).toContainText("Opted out");
  await expect(p.getByText("Send reply")).toHaveCount(0);
});
test("operations ownership release and temporary disconnect", async ({
  page: p,
}) => {
  await login(p);
  const chat = await customer(p, "handoff");
  await chat.getByRole("button", { name: "Talk to a person" }).click();
  await expect(chat.locator(".notice")).toContainText("requested");
  await p.bringToFront();
  await p.goto("/ops/inbox");
  await p.locator(".thread").filter({ hasText: "handoff-" }).first().click();
  p.on("dialog", (d) => d.accept());
  await p.getByText("Take ownership").click();
  await p.getByText("Release", { exact: true }).click();
  await expect(p.getByText("Take ownership")).toBeVisible();
  await p.context().setOffline(true);
  await p.getByLabel("Refresh").click();
  await expect(p.locator(".work [role=alert]")).toBeVisible();
  await p.context().setOffline(false);
  await expect(p.locator(".work [role=alert]")).toHaveCount(0);
});
test("operations keyboard navigation and responsive layouts", async ({
  page: p,
}) => {
  await login(p);
  for (const width of [320, 375, 390, 768, 1280, 1440]) {
    await p.setViewportSize({ width, height: 850 });
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await shot(p, String(width));
  }
  await p.setViewportSize({ width: 375, height: 812 });
  await p.getByLabel("Navigation").focus();
  await p.keyboard.press("Enter");
  await shot(p, "navigation");
  await p.getByRole("link", { name: "Shipments", exact: true }).click();
  await expect(p.locator("tbody button").first()).toBeVisible();
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});

test("administrator can review evaluation history without launching jobs", async ({
  page: p,
}) => {
  await login(p);
  await p.goto("/ops/evaluation");
  await expect(p.getByText("Evaluation history")).toBeVisible();
  await expect(
    p.getByText(/No runs recorded|Recent runs/).first(),
  ).toBeVisible();
  await expect(
    p.getByRole("button", { name: /launch|run evaluation/i }),
  ).toHaveCount(0);
  await shot(p, "evaluation");
});

test("administrator issues a private chat link and a separate customer session exchanges it once", async ({
  page: p,
  browser,
}) => {
  await login(p);
  await p.goto("/ops/inbox");
  await p.locator(".thread").filter({ hasText: "handoff-" }).first().click();
  await p.getByText("Customer chat invitation", { exact: true }).click();
  // Use browser-local memory instead of touching the participant's clipboard.
  await p.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (s: string) => {
          Reflect.set(window, "testInvitation", s);
        },
      },
    });
  });
  p.on("dialog", (d) => d.accept());
  await p.getByRole("button", { name: "Replace and copy" }).click();
  await expect(p.getByText(/Private link copied/)).toBeVisible();
  const link = await p.evaluate(() => Reflect.get(window, "testInvitation"));
  const context = await browser.newContext({
    viewport: { width: 390, height: 820 },
  });
  try {
    const chat = await context.newPage();
    await chat.goto(link);
    await expect(chat.locator("article").first()).toBeVisible();
    await expect(chat).toHaveURL(/\/chat$/);
    await chat.locator("textarea").fill("Hello there");
    await chat.keyboard.press("Enter");
    await expect(chat.locator(".customer")).toHaveCount(1);
    await p.getByRole("button", { name: "Revoke access" }).click();
    await expect(p.getByText("Access revoked.")).toBeVisible();
    await chat.reload();
    await expect(chat.locator("textarea")).toHaveCount(0);
  } finally {
    await context.close();
  }
});
