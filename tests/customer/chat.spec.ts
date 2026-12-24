import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const shot = async (page: Page, name: string) => {
  await page.screenshot({
    path: "private/screenshots/" + name + ".png",
    fullPage: true,
  });
};
async function enter(page: Page, key: string) {
  const url = JSON.parse(
    readFileSync("private/browser/invites.json", "utf8"),
  ).links[key];
  await page.goto(url).catch(() => {
    throw Error("Opening chat failed");
  });
  await expect(page.locator(".history article").first()).toBeVisible();
  await expect(page).toHaveURL(/\/chat$/);
}
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function schedule(p: Page) {
  await button(p, "Reschedule").click();
  await p.locator("[name=day]").first().check();
  await p.locator("[value=morning]").check();
  await button(p, "Review details").click();
  await expect(p.locator(".review")).toBeVisible();
}
test("landing, single outreach, valid schedule and booking", async ({
  page: p,
}) => {
  await p.goto("/");
  await shot(p, "landing");
  await enter(p, "welcome");
  await shot(p, "initial");
  await p.reload();
  await expect(p.locator("article")).toHaveCount(1);
  await button(p, "Reschedule").click();
  for (const day of await p
    .locator("[name=day]")
    .evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value)))
    expect(new Date(day).getUTCDay()).not.toBe(0);
  await p.locator("[name=day]").last().check();
  await p.locator("[value=evening]").check();
  await shot(p, "schedule");
  await button(p, "Review details").click();
  await button(p, "Confirm").evaluate((b) => {
    (b as HTMLButtonElement).click();
    (b as HTMLButtonElement).click();
  });
  await expect(p.locator(".notice")).toHaveText("Delivery reattempt booked");
  await shot(p, "verified");
  await p.reload();
  await expect(p.locator(".customer")).toHaveCount(2);
});
async function fill(p: Page, pin: string) {
  for (const [name, value] of Object.entries({
    house: "7",
    street: "Oak Street",
    landmark: "Beacon",
    city: "Mockville",
    pincode: pin,
  }))
    await p.locator("[name=" + name + "]").fill(value);
}
test("Hindi address review, serviceability and language switch", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 375, height: 812 });
  await enter(p, "address");
  await expect(p.locator("article")).toContainText(/[\u0900-\u097f]/);
  await shot(p, "hindi");
  await button(p, "पता सुधारें").click();
  await fill(p, "654321");
  await shot(p, "address");
  await button(p, "विवरण देखें").click();
  await expect(p.locator(".review")).toContainText("Oak Street");
  await p.locator("select").selectOption("en");
  await expect(p.locator(".review")).toContainText("Pincode serviceable");
  await button(p, "Confirm").click();
  await expect(p.locator(".notice")).toHaveText("Address updated");
});
test("invalid, unserved and unavailable pin", async ({ page: p }) => {
  await enter(p, "failure");
  await button(p, "Correct address").click();
  await fill(p, "000000");
  await button(p, "Review details").click();
  await expect(p.locator("input:invalid")).toHaveCount(1);
  await fill(p, "111111");
  await button(p, "Review details").click();
  await expect(p.locator("article").last()).toContainText("isn't served");
  await button(p, "Correct address").click();
  await fill(p, "222222");
  await button(p, "Review details").click();
  await expect(p.locator("article").last()).toContainText("couldn't check");
  await expect(p.locator(".review")).toHaveCount(0);
});
test("Tamil scheduling", async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await enter(p, "tamil");
  await expect(p.locator("article")).toContainText(/[\u0b80-\u0bff]/);
  await button(p, "நேரம் மாற்று").click();
  await p.locator("[name=day]").last().check();
  await p.locator("[value=afternoon]").check();
  await button(p, "விவரங்களைச் சரிபார்").click();
  await expect(p.locator(".review")).toBeVisible();
  await shot(p, "tamil");
  await button(p, "உறுதி செய்").click();
  await expect(p.locator(".notice")).toHaveText("மறு விநியோக நேரம் பதிவு செய்யப்பட்டது");
});
for (const [key, action, review, confirm, result] of [
  [
    "prepaid",
    "Prepaid chunein",
    "Details dekhein",
    "Pakka karein",
    "Payment mode prepaid ho gaya",
  ],
  [
    "return",
    "Return parcel",
    "Review details",
    "Confirm",
    "Return request accepted",
  ],
]) {
  test(key + " requires confirmation", async ({ page: p }) => {
    await enter(p, key);
    await button(p, action).click();
    await button(p, review).click();
    await button(p, confirm).click();
    await expect(p.locator(".notice")).toContainText(result);
  });
}
test("uncertain write survives reload", async ({ page: p }) => {
  await enter(p, "uncertain");
  await schedule(p);
  await button(p, "Confirm").click();
  await expect(p.locator(".notice")).toContainText("unknown");
  await p.reload();
  await expect(p.locator(".notice")).toContainText("unknown");
  await shot(p, "uncertain");
});
test("human assistance and STOP", async ({ page: p }) => {
  await enter(p, "help");
  await button(p, "Talk to a person").click();
  await expect(p.locator(".notice")).toContainText("requested");
  await shot(p, "human");
  await button(p, "Conversation options").click();
  await button(p, "Stop messages").click();
  await expect(p.locator(".notice")).toHaveText("Messages stopped");
  await p.reload();
  await expect(p.locator(".notice")).toHaveText("Messages stopped");
  await expect(p.locator("textarea")).toHaveCount(0);
  await shot(p, "stop");
});
function run(arg: string) {
  execFileSync(
    process.execPath,
    ["--conditions=react-server", "scripts/demo.mjs", arg],
    { stdio: "ignore" },
  );
}
test("authorized takeover and natural STOP", async ({ page: p }) => {
  await enter(p, "operator");
  run("--operator");
  await expect(p.locator(".operator")).toContainText("I can help");
  await p.locator("textarea").fill("STOP");
  await p.keyboard.press("Enter");
  await expect(p.locator(".notice")).toHaveText("Messages stopped");
});
test("abuse closes without return", async ({ page: p }) => {
  await enter(p, "closed");
  await p.locator("textarea").fill("idiot");
  await p.keyboard.press("Enter");
  await expect(p.locator(".notice")).toHaveText("Conversation closed");
});
test("expired and missing session", async ({ page: p }) => {
  await p.goto("/chat");
  await expect(p.locator(".gate")).toContainText("expired");
  await enter(p, "session");
  run("--expire");
  await expect(p.locator(".gate")).toContainText("expired");
});
test("reconnect, keyboard and plain text", async ({ page: p }) => {
  await enter(p, "offline");
  await p.context().setOffline(true);
  await expect(p.locator(".tray [role=alert]")).toBeVisible();
  await p.context().setOffline(false);
  await expect(p.locator(".tray [role=alert]")).toHaveCount(0);
  await p.locator("textarea").focus();
  await p.keyboard.insertText("<b>hello</b>");
  await p.keyboard.press("Shift+Enter");
  await p.keyboard.insertText("test");
  await p.keyboard.press("Enter");
  await expect(p.locator(".customer p")).toContainText("<b>hello</b>");
  await expect(p.locator(".customer p b")).toHaveCount(0);
});
test("stale proposal rejected in second tab", async ({ page: p }) => {
  await enter(p, "stale");
  await schedule(p);
  const other = await p.context().newPage();
  await other.goto("/chat");
  await expect(other.locator(".review")).toBeVisible();
  await other.route("**/api/customer*", (r) =>
    r.request().method() === "GET" ? r.abort() : r.continue(),
  );
  await button(p, "Change details").click();
  await expect(p.locator("dialog")).toBeVisible();
  const result = other.waitForResponse((r) => r.request().method() === "POST");
  await button(other, "Confirm").click();
  expect((await result).status()).toBe(409);
});
test("session replacement clears the old tab, no local copies", async ({
  page: p,
}) => {
  await enter(p, "security");
  expect(
    await p.evaluate(() => [
      location.hash,
      document.cookie,
      localStorage.length,
      sessionStorage.length,
    ]),
  ).toEqual(["", "", 0, 0]);
  const other = await p.context().newPage();
  await enter(other, "stop");
  await p.bringToFront();
  await expect(p.locator(".gate")).toContainText("expired");
});
test("responsive widths", async ({ page: p }) => {
  await p.setViewportSize({ width: 375, height: 800 });
  await p.goto("/");
  await shot(p, "landing-mobile");
  await enter(p, "layout");
  for (const width of [320, 375, 390, 768, 1280]) {
    await p.setViewportSize({ width, height: 740 });
    await expect(p.locator("textarea")).toBeInViewport();
    expect(
      await p.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await shot(p, "chat-" + width);
  }
});
