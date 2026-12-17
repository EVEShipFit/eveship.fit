import { expect, test, type Page } from "@playwright/test";

const RIFTER = "/?fit=esf1:CgUIARDLBA";

test("the site loads", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "EVEShip.fit - View, Create, and Share your EVE Online ship fits online" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/EVEShipFit");
  await expect(page.getByRole("link", { name: "Discord" })).toHaveAttribute("href", "https://discord.gg/S5V5BkvNf7");
});

test("the preview banner links to the same fit on eveship.fit", async ({ page }) => {
  await page.goto(RIFTER);
  const banner = page.getByRole("complementary", { name: "Preview site" });
  if (process.env.VITE_PREVIEW !== "true") {
    await expect(banner).toHaveCount(0);
    return;
  }

  await page.route("https://eveship.fit/**", (route) => route.fulfill({ body: "" }));
  await banner.getByRole("link", { name: "Go to eveship.fit →" }).click();
  await expect(page).toHaveURL(`https://eveship.fit${RIFTER}`);
});

test("the fitting window shows its statistics", async ({ page }) => {
  await page.goto(RIFTER);
  await expect(page.getByRole("region", { name: "Fitting Window" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("region", { name: "Statistics" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Item Browser" })).toBeVisible();
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible();
  await expect(page.getByText(/^EVEShip\.fit \S+ · EVE data from \d{4}-\d{2}-\d{2}$/)).toBeVisible();
});

test("No skills flags the skills the fit misses, also after a reload", async ({ page }) => {
  await page.goto(RIFTER);
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("img", { name: /^Missing Skills/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Character All L5" }).click();
  await page
    .getByRole("dialog", { name: "Character" })
    .getByRole("button", { name: /^All L0/ })
    .click();
  await expect(page.getByRole("button", { name: "Character All L0" })).toBeVisible();
  await expect(page.getByRole("img", { name: /^Missing Skills/ })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Character All L0" })).toBeVisible({ timeout: 30_000 });
});

test("a pasted skill list flies the fit, also after a reload", async ({ page }) => {
  await page.goto(RIFTER);
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Character All L5" }).click();
  await page.getByRole("button", { name: "+ Import someone's skills" }).click();

  const dialog = page.getByRole("dialog", { name: "Import Character" });
  await dialog
    .getByRole("textbox", { name: /Paste a share link/ })
    .fill("Spaceship Command 1\nMinmatar Frigate 1\nNot a skill 5");
  await expect(dialog.getByText("2 skills found.")).toBeVisible();
  await expect(dialog.getByText("Skipped, not a skill: Not a skill 5")).toBeVisible();
  await dialog.getByRole("textbox", { name: "Name" }).fill("Newbro");
  await dialog.getByRole("button", { name: "Add character" }).click();

  await expect(page.getByRole("button", { name: "Character Newbro" })).toBeVisible();
  await expect(page.getByRole("img", { name: /^Missing Skills/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Character Newbro" })).toBeVisible({ timeout: 30_000 });
});

test("the UI scale defaults to 100%, and keeps what is picked after a reload", async ({ page }) => {
  await page.setViewportSize({ width: 2400, height: 1400 });
  await page.goto(RIFTER);
  const window = page.getByRole("region", { name: "Fitting Window" });
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible({ timeout: 30_000 });
  const scale = page.getByRole("combobox", { name: "UI scale" });
  await expect(scale).toHaveValue("1");
  const width = (await window.boundingBox())!.width;

  await scale.selectOption("125%");
  await expect.poll(async () => (await window.boundingBox())!.width).toBeGreaterThan(width * 1.2);

  await page.reload();
  await expect(page.getByRole("combobox", { name: "UI scale" })).toHaveValue("1.25", { timeout: 30_000 });
});

test("the ship shows in 3D, and 2D is kept when picked", async ({ page }) => {
  await page.goto(RIFTER);
  const wheel = page.getByRole("region", { name: "Fitting", exact: true });
  await expect(wheel.locator("canvas[data-shown]")).toBeVisible({ timeout: 30_000 });

  await wheel.getByText("2D", { exact: true }).click();
  await expect(wheel.locator('img[src^="/hologram/"]')).toBeVisible();
  await expect(wheel.locator("canvas")).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("radio", { name: "2D" })).toBeChecked({ timeout: 30_000 });
  await expect(wheel.locator('img[src^="/hologram/"]')).toBeVisible();
});

test("the ship stays a picture when it cannot show in 3D", async ({ page }) => {
  let tries = 0;
  await page.route("**/*.hull", (route) => {
    tries++;
    return route.abort();
  });
  await page.goto(RIFTER);
  const wheel = page.getByRole("region", { name: "Fitting", exact: true });
  await expect(page.getByRole("radio", { name: "3D" })).toBeChecked({ timeout: 30_000 });
  await expect(wheel.locator('img[src^="/hologram/"]')).toBeVisible();
  await expect(wheel.locator("canvas[data-shown]")).toHaveCount(0);
  // It does not try again and again.
  await page.waitForTimeout(1_000);
  expect(tries).toBeLessThanOrEqual(2);
});

test("dragging the window corner outlines and picks a UI scale, while 90% fits", async ({ page }) => {
  await page.setViewportSize({ width: 2400, height: 1400 });
  await page.goto(RIFTER);
  const fittingWindow = page.getByRole("region", { name: "Fitting Window" });
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible({ timeout: 30_000 });
  const grip = page.getByTitle("Drag to scale the UI");
  await expect(grip).toBeVisible();
  const box = (await fittingWindow.boundingBox())!;
  const corner = (await grip.boundingBox())!;
  const x = corner.x + corner.width / 2;
  const y = corner.y + corner.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + box.width * 0.13, y + box.height * 0.13, { steps: 5 });
  const outline = page.getByTestId("scale-outline");
  await expect(outline).toHaveText("125%");
  const outlined = (await outline.boundingBox())!;
  expect((await fittingWindow.boundingBox())!.width).toBe(box.width);
  await page.mouse.up();
  await expect(page.getByRole("combobox", { name: "UI scale" })).toHaveValue("1.25");
  await expect(outline).toHaveCount(0);
  await expect.poll(async () => (await fittingWindow.boundingBox())!.width + 2).toBeCloseTo(outlined.width, 0);
  expect((await fittingWindow.boundingBox())!.x - 1).toBeCloseTo(outlined.x, 0);

  await page.reload();
  await expect(page.getByRole("combobox", { name: "UI scale" })).toHaveValue("1.25", { timeout: 30_000 });

  await page.setViewportSize({ width: 1300, height: 900 });
  await expect(grip).toBeVisible();
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(page.getByRole("button", { name: "Item Browser" })).toBeVisible();
  await expect(grip).toHaveCount(0);
});

test("the wheel stays in place when the item browser closes", async ({ page }) => {
  await page.setViewportSize({ width: 2400, height: 1400 });
  await page.goto(RIFTER);
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible({ timeout: 30_000 });
  const toggle = page.getByRole("button", { name: "Item Browser" });
  const x = async () => (await toggle.boundingBox())!.x;
  const before = await x();
  await expect.poll(x).toBeCloseTo(before, 0);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  for (let i = 0; i < 5; i++) {
    expect(await x()).toBeCloseTo(before, 0);
    await page.waitForTimeout(50);
  }
});

test("without a fit, the wheel asks for a hull until one is picked, and the logo goes back", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByText("To start, drag a hull here from the left, or right-click it and pick Simulate Ship."),
  ).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByRole("region", { name: "Statistics" })).toHaveCount(0);

  const hulls = page.getByRole("list", { name: "Hulls" });
  await hulls.getByRole("button", { name: "Frigate", exact: true }).click();
  await hulls.getByRole("button", { name: /^Minmatar/ }).click();
  await hulls.getByRole("button", { name: "Simulate Slasher" }).click();
  await expect(
    page.getByText("To start, drag a hull here from the left, or right-click it and pick Simulate Ship."),
  ).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Statistics" })).toBeVisible();
  const history = page.getByRole("group", { name: "Simulation History" });
  await expect(history.getByRole("button", { name: / of \d+$/ })).toHaveAccessibleName("1 of 1");
  await expect.poll(() => new URL(page.url()).searchParams.get("fit")).toMatch(/^esf1:/);

  await page.getByRole("link", { name: "EVEShip.fit", exact: true }).click();
  await expect(
    page.getByText("To start, drag a hull here from the left, or right-click it and pick Simulate Ship."),
  ).toBeVisible({
    timeout: 30_000,
  });
  expect(new URL(page.url()).search).toBe("");
});

test("without a fit, picking a Rifter picks it", async ({ page }) => {
  await page.goto("/");
  const placeholder = page.getByText(/^To start, drag a hull here/);
  await expect(placeholder).toBeVisible({ timeout: 30_000 });

  const hulls = page.getByRole("list", { name: "Hulls" });
  await hulls.getByRole("button", { name: "Frigate", exact: true }).click();
  await hulls.getByRole("button", { name: /^Minmatar/ }).click();
  await hulls.getByText("Rifter", { exact: true }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Simulate Ship" }).click();
  await expect(placeholder).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Statistics" })).toBeVisible();
});

test("without a fit, dropping a hull on the wheel picks it", async ({ page }) => {
  await page.goto("/");
  const placeholder = page.getByText(/^To start, drag a hull here/);
  await expect(placeholder).toBeVisible({ timeout: 30_000 });

  const hulls = page.getByRole("list", { name: "Hulls" });
  await hulls.getByRole("button", { name: "Frigate", exact: true }).click();
  await hulls.getByRole("button", { name: /^Minmatar/ }).click();
  await hulls.getByText("Slasher", { exact: true }).dragTo(placeholder);
  await expect(placeholder).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Statistics" })).toBeVisible();
});

test("a fit link opens its fit, and the url keeps it", async ({ page }) => {
  // v3 link of "Link Rifter" with a 200mm AutoCannon I.
  await page.goto(
    "/?fit=v3:H4sIAAAAAAAAAyvOyCzQMbUw1/HJzMtWCMpMK0kt0uHKzU8pzUnV8chMz9Ax1DGyMDfWcUwuySxL1TG0MEWRNcKQTSnKz0vVMTKxMNMx1DHgSk4sSs8HSegYGhhwAQBLJK6dbwAAAA==&x=1#h",
  );
  await expect(page.getByText("Link Rifter", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => new URL(page.url()).search + new URL(page.url()).hash).toMatch(/^\?x=1&fit=esf1:[\w-]+#h$/);

  await page.reload();
  await expect(page.getByText("Link Rifter", { exact: true })).toBeVisible({ timeout: 30_000 });
});

test("a v1 #fit: link opens its fit, and the url moves it to ?fit=", async ({ page }) => {
  await page.goto(
    "/#fit:v3:H4sIAAAAAAAAAyvOyCzQMbUw1/HJzMtWCMpMK0kt0uHKzU8pzUnV8chMz9Ax1DGyMDfWcUwuySxL1TG0MEWRNcKQTSnKz0vVMTKxMNMx1DHgSk4sSs8HSegYGhhwAQBLJK6dbwAAAA==",
  );
  await expect(page.getByText("Link Rifter", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => new URL(page.url()).search + new URL(page.url()).hash).toMatch(/^\?fit=esf1:[\w-]+$/);
});

test("an edit to the fit updates the url", async ({ page }) => {
  const link = () => new URL(page.url()).searchParams.get("fit");
  await page.goto(RIFTER);
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect.poll(link).toMatch(/^esf1:/);
  const empty = link();

  await page.getByRole("tab", { name: "Modules" }).click();
  await page.getByRole("searchbox", { name: "Search" }).fill("damage control ii");
  await page.getByRole("button", { name: "Damage Control II", exact: true }).dblclick();
  const fitting = page.getByRole("region", { name: "Fitting" });
  await expect(fitting.getByRole("button", { name: /^Damage Control II,/ })).toBeVisible();
  await expect.poll(link).not.toBe(empty);
  const edited = link();

  const history = page.getByRole("group", { name: "Simulation History" });
  await history.getByRole("button", { name: "Back" }).click();
  await expect(fitting.getByRole("button", { name: /^Damage Control II,/ })).toHaveCount(0);
  expect(link()).toBe(empty);
  await history.getByRole("button", { name: "Forward" }).click();
  expect(link()).toBe(edited);

  await page.reload();
  await expect(fitting.getByRole("button", { name: /^Damage Control II,/ })).toBeVisible({ timeout: 30_000 });
});

test("a broken fit link says so, and keeps the link until the fit changes", async ({ page }) => {
  const link = () => new URL(page.url()).searchParams.get("fit");
  await page.goto("/?fit=v3:broken");
  const dialog = page.getByRole("dialog", { name: "Broken Fit Link" });
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await expect(dialog).toContainText("This link has a fit that EVEShip.fit could not load.");
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText("To start, drag a hull here from the left, or right-click it and pick Simulate Ship."),
  ).toBeVisible();
  expect(link()).toBe("v3:broken");

  const hulls = page.getByRole("list", { name: "Hulls" });
  await hulls.getByRole("button", { name: "Frigate", exact: true }).click();
  await hulls.getByRole("button", { name: /^Minmatar/ }).click();
  await hulls.getByRole("button", { name: "Simulate Slasher" }).click();
  await expect.poll(link).toMatch(/^esf1:/);
});

test("the item browser and statistics go below the window on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(RIFTER);
  await expect(page.getByRole("region", { name: "Statistics" })).toBeAttached({ timeout: 30_000 });
  await expect(page.getByRole("region", { name: "Item Browser" })).toBeAttached();
  await expect(page.getByRole("button", { name: "Statistics" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Item Browser" })).toHaveCount(0);
});

test("Support shows both ways to donate", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Support" }).click();
  const card = page.getByRole("dialog", { name: "Support EVEShip.fit" });
  await expect(card.getByRole("link", { name: "Sponsor on GitHub" })).toHaveAttribute(
    "href",
    "https://github.com/sponsors/EVEShipFit",
  );
  await expect(card.getByRole("link", { name: "EVEShip.fit" })).toHaveAttribute(
    "href",
    "https://evewho.com/corporation/98753333",
  );
  await expect(card.getByRole("button", { name: "Copy corporation name" })).toBeVisible();
});

test("fits saved by v1 move into the browser fittings", async ({ page }) => {
  const v1 = [{ name: "Old Rifter", shipTypeId: 587, modules: [], drones: [], cargo: [] }];
  await page.goto("/");
  await page.evaluate((fits) => localStorage.setItem("fits", JSON.stringify(fits)), v1);
  await page.reload();

  await page.getByRole("button", { name: "Browser Fittings" }).click({ timeout: 30_000 });
  const hulls = page.getByRole("list", { name: "Hulls" });
  await hulls.getByRole("button", { name: "Frigate" }).click();
  await hulls.getByRole("button", { name: /^Minmatar/ }).click();
  await expect(hulls.getByRole("button", { name: "Rifter", exact: true })).toHaveAccessibleDescription(
    /^Browser Fittings: 1 /,
  );
  await expect
    .poll(() => page.evaluate(() => [localStorage.getItem("fits"), localStorage.getItem("fits-v1")]))
    .toEqual([null, JSON.stringify(v1)]);
});

test("the OG image shows the linked fit in preview", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 630 });
  // v3 link of "Link Rifter" with a 200mm AutoCannon I.
  await page.goto(
    "/og?fit=v3:H4sIAAAAAAAAAyvOyCzQMbUw1/HJzMtWCMpMK0kt0uHKzU8pzUnV8chMz9Ax1DGyMDfWcUwuySxL1TG0MEWRNcKQTSnKz0vVMTKxMNMx1DHgSk4sSs8HSegYGhhwAQBLJK6dbwAAAA==",
  );
  await expect(page.locator("body")).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await expect(page.getByRole("region", { name: "Statistics" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Simulation History" })).toHaveCount(0);
  await expect(page.getByText("Link Rifter", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Fitting", exact: true }).getByRole("button")).toHaveCount(0);
  await expect(page.locator('[data-state="active"]')).not.toHaveCount(0);
  const window = await page.getByRole("region", { name: "Fitting Window" }).boundingBox();
  expect(window!.height).toBeLessThanOrEqual(630);
});

test("the OG image of a broken link says so", async ({ page }) => {
  await page.goto("/og?fit=v3:broken");
  await expect(page.locator("body")).toHaveAttribute("data-ready", "error", { timeout: 30_000 });
  await expect(page.getByText("This fit could not load.")).toBeVisible();
});

const SDE = "**/assets/sde-*.dat";
// main.tsx and og.tsx share it, so it is a chunk of its own that the page imports.
const DATA_CHUNK = "**/assets/data-*.js";
const COULD_NOT_LOAD = "EVEShip.fit could not load. Please reload the page.";

/** Answers the files at `url` with `status`, up to and including page load `until`; returns how often the page loaded. */
async function breakFile(page: Page, url: string, status: number, until = Infinity) {
  let loads = 0;
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) loads++;
  });
  await page.route(url, (route) => (loads <= until ? route.fulfill({ status }) : route.fallback()));
  return () => loads;
}

test("the page reloads itself when a file is gone, and keeps its link", async ({ page }) => {
  const loads = await breakFile(page, SDE, 404, 1);
  await page.goto("/?fit=esf1:CgUIARDLBA#skills:90000001/abc");
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("dialog", { name: "Import Character" })).toBeVisible();
  expect(loads()).toBe(2);
});

test("the page reloads itself only once when a file stays gone", async ({ page }) => {
  const loads = await breakFile(page, SDE, 404);
  await page.goto(RIFTER, { waitUntil: "commit" });
  await expect(page.getByText(COULD_NOT_LOAD)).toBeVisible({ timeout: 30_000 });
  expect(loads()).toBe(2);
});

test("the page does not reload itself when a file fails otherwise", async ({ page }) => {
  const loads = await breakFile(page, SDE, 500);
  await page.goto(RIFTER);
  await expect(page.getByText(COULD_NOT_LOAD)).toBeVisible({ timeout: 30_000 });
  expect(loads()).toBe(1);
});

test("the page reloads itself when a script is gone, and keeps its link", async ({ page }) => {
  const loads = await breakFile(page, DATA_CHUNK, 404, 1);
  await page.goto("/?fit=esf1:CgUIARDLBA#skills:90000001/abc");
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("dialog", { name: "Import Character" })).toBeVisible();
  expect(loads()).toBe(2);
});

/** Loads the page with the data chunk failing with `status`, and waits until reload.js looked at it on the last load. */
async function loadWithoutScript(page: Page, status: number, expectedLoads: number) {
  const loads = await breakFile(page, DATA_CHUNK, status);
  let checks = 0;
  page.on("request", (request) => {
    if (request.method() === "HEAD") checks++;
  });
  await page.goto(RIFTER, { waitUntil: "commit" });
  await expect.poll(() => checks, { timeout: 30_000 }).toBe(expectedLoads);
  // Long enough for a reload it should not do to start.
  await page.waitForTimeout(1_000);
  return loads();
}

test("the page reloads itself only once when a script stays gone", async ({ page }) => {
  expect(await loadWithoutScript(page, 404, 2)).toBe(2);
});

test("the page does not reload itself when a script fails otherwise", async ({ page }) => {
  expect(await loadWithoutScript(page, 500, 1)).toBe(1);
});

test("the page reloads itself when a stylesheet is gone", async ({ page }) => {
  const loads = await breakFile(page, "**/assets/main-*.css", 404, 1);
  await page.goto(RIFTER);
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible({ timeout: 30_000 });
  expect(loads()).toBe(2);
});

test("the page checks again once back online, and reloads itself when a script is gone", async ({ page, context }) => {
  let offline = true;
  // Fails while offline; once back, the chunk is gone to reload.js, and there for the reloaded page.
  await page.route("**/assets/data-*.js", (route) => {
    if (offline) return route.abort();
    if (route.request().method() === "HEAD") return route.fulfill({ status: 404 });
    return route.fallback();
  });
  let loads = 0;
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) loads++;
  });
  const aborted = page.waitForEvent("requestfailed", (request) => request.method() === "HEAD");
  await page.goto(RIFTER, { waitUntil: "commit" });
  await aborted;
  offline = false;
  await context.setOffline(true);
  await context.setOffline(false);
  await expect.poll(() => loads, { timeout: 30_000 }).toBe(2);
});
