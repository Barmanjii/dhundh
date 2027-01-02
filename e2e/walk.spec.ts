import { expect, type Page, test } from "@playwright/test";

test.use({ permissions: ["geolocation"], geolocation: { latitude: 18.5196, longitude: 73.8554 } });

const mapReady = (page: Page) =>
  expect(page.locator(".maplibregl-canvas")).toBeVisible({ timeout: 20_000 });

/** A made-up walk south from Shaniwar Wada. */
async function walkSouth(page: Page, steps: number) {
  for (let i = 1; i <= steps; i++) {
    await page
      .context()
      .setGeolocation({ latitude: 18.5196 - i * 0.0003, longitude: 73.8554, accuracy: 20 });
    await page.waitForTimeout(120);
  }
}

const areas = async (page: Page) => Number(await page.locator("#areas").textContent());

test("a walk clears fog and gives results", async ({ page }) => {
  const outside: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => {
    if (!/^(http:\/\/localhost|blob:|data:)/.test(request.url())) outside.push(request.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));

  await page.goto("/");
  await mapReady(page);
  await page.getByRole("spinbutton").fill("80");
  await page.getByRole("button", { name: "Start walk" }).click();
  await walkSouth(page, 12);
  await expect.poll(() => areas(page)).toBeGreaterThan(5);
  await page.screenshot({ path: test.info().outputPath("walking.png") });

  await page.getByRole("button", { name: "Finish walk" }).click();
  await page.getByRole("spinbutton").fill("79");
  await page.getByRole("button", { name: "See results" }).click();
  await expect(page.locator("#results")).toContainText("Areas cleared");
  await page.screenshot({ path: test.info().outputPath("results.png") });

  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
});

test("a reload in the middle of a walk loses nothing", async ({ page }) => {
  await page.goto("/");
  await mapReady(page);
  await page.getByRole("button", { name: "Start walk" }).click();
  await walkSouth(page, 8);
  await expect.poll(() => areas(page)).toBeGreaterThan(3);
  const before = await areas(page);
  await page.reload();
  await expect(page.getByRole("button", { name: "Finish walk" })).toBeVisible();
  expect(await areas(page)).toBeGreaterThanOrEqual(before);
});

test("the dimmed screen keeps tracking", async ({ page }) => {
  await page.goto("/");
  await mapReady(page);
  await page.getByRole("button", { name: "Start walk" }).click();
  await page.getByRole("button", { name: "Dim screen" }).click();
  await walkSouth(page, 6);
  await expect
    .poll(async () => Number(await page.locator("#dark-areas").textContent()))
    .toBeGreaterThan(2);
  await page.locator("#dark").dblclick();
  await expect(page.getByRole("button", { name: "Finish walk" })).toBeVisible();
});

test("says what to do when location is refused", async ({ page, context }) => {
  await context.clearPermissions();
  await page.goto("/");
  await page.getByRole("button", { name: "Start walk" }).click();
  await expect(page.getByRole("status")).toContainText("Location is off");
});

test("a walk can start before the map arrives, and without it", async ({ page }) => {
  let refuse = () => {};
  const refused = new Promise<void>((resolve) => {
    refuse = resolve;
  });
  await page.route(/assets\/map-.*\.js/, async (route) => {
    await refused;
    await route.abort();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Start walk" }).click();
  await expect.poll(() => areas(page)).toBeGreaterThan(0);
  refuse();
  await expect(page.getByRole("status")).toContainText("The map did not load");
  await expect(page.getByRole("button", { name: "Finish walk" })).toBeVisible();
});
