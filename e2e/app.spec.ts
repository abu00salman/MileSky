import { expect, test } from "@playwright/test";

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const errors: string[] = [];

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/favicon|Download the React DevTools/.test(m.text())) errors.push(m.text());
  });
});

test.afterEach(() => {
  expect(errors, "no client-side errors").toEqual([]);
});

test("home is Arabic RTL by default and English LTR on /en", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/ar$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.getByRole("form").first()).toBeVisible();
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("button", { name: "Search flights" })).toBeVisible();
});

test("search form: pick airports, submit, see labelled demo results and flight details", async ({ page }) => {
  await page.goto("/en");
  const from = page.getByRole("combobox", { name: /From/ });
  await from.fill("Jeddah");
  await page.getByRole("option", { name: /JED/ }).first().click();
  const to = page.getByRole("combobox", { name: /^To/ });
  await to.fill("LHR");
  await page.getByRole("option", { name: /LHR/ }).first().click();
  await page.getByRole("button", { name: "Business" }).click();
  await page.getByRole("button", { name: "Search flights" }).click();
  await expect(page).toHaveURL(/\/en\/search\?.*from=JED.*to=LHR/);
  await expect(page.getByText("Demo data").first()).toBeVisible();
  const firstOffer = page.locator("a[href*='/flight?id=']").first();
  await expect(firstOffer).toBeVisible();
  await firstOffer.click();
  await expect(page).toHaveURL(/\/en\/flight\?id=/);
  await expect(page.getByText(/JED/).first()).toBeVisible();
});

test("results via URL in Arabic, with calendar", async ({ page }) => {
  await page.goto(`/ar/search?from=RUH&to=region:Europe&start=${day(3)}&end=${day(60)}&cabins=business`);
  await expect(page.getByText("بيانات تجريبية").first()).toBeVisible();
  await expect(page.locator("a[href*='/flight?id=']").first()).toBeVisible();
});

test("register, then wallet and radar require no airline passwords", async ({ page }) => {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
  await page.goto("/en/register");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Correct-Horse-9!");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).not.toHaveURL(/register/);
  await page.goto("/en/wallet");
  await expect(page.locator("input[type=password]")).toHaveCount(0);
  await page.goto("/en/radar");
  await expect(page.locator("input[type=password]")).toHaveCount(0);
  await page.goto("/en/profile");
  await expect(page.locator("#main").getByText(email)).toBeVisible();
});

test("assistant answers in rules mode, grounded in a search", async ({ page }) => {
  await page.goto("/en/assistant");
  await page.getByRole("textbox", { name: /Two business seats/ }).fill("Business from Riyadh to London next month");
  await page.getByRole("button", { name: /Send/ }).click();
  await expect(page.getByText(/Basic mode/).first()).toBeVisible();
  await expect(page.getByText(/demo data/i).first()).toBeVisible();
});

test("static pages and status render", async ({ page }) => {
  for (const p of ["/ar/explore", "/ar/calculator", "/ar/help", "/ar/privacy", "/ar/terms", "/ar/status", "/en/settings", "/ar/forgot-password", "/en/reset-password"]) {
    const res = await page.goto(p);
    expect(res?.status(), p).toBe(200);
    await expect(page.locator("h1").first()).toBeVisible();
  }
});
