import { expect, test, type Page } from "@playwright/test";

const RIFTER = "/?fit=esf1:CgUIARDLBA";

const guideButton = (page: Page) => page.getByRole("button", { name: /^Guide/ });
const panel = (page: Page) => page.getByRole("dialog", { name: "Guide", exact: true });
const ring = (page: Page) => page.getByTestId("guide-ring");
const dim = (page: Page) => page.getByTestId("guide-dim");
const step = (page: Page, title: string) => page.getByRole("dialog", { name: title, exact: true });
/** The user can use the page, and the tour is still there. */
const expectWaits = async (page: Page, title: string) => {
  await expect(dim(page)).toHaveCSS("pointer-events", "none");
  await expect(step(page, title)).toBeVisible();
};

test("every guide points at something in the example fit", async ({ page }) => {
  test.setTimeout(120_000);
  // The price, without asking ESI.
  await page.route("https://esi.evetech.net/**/markets/prices/**", (route) =>
    route.fulfill({ json: [{ type_id: 587, average_price: 500_000, adjusted_price: 500_000 }] }),
  );
  await page.goto("/");
  await guideButton(page).click({ timeout: 30_000 });
  const rows = panel(page).getByRole("listitem").getByRole("button");
  const count = await rows.count();
  expect(count).toBeGreaterThan(10);

  const titles: string[] = [];
  for (let index = 0; index < count; index++)
    titles.push((await rows.nth(index).innerText()).split("\n")[0]!.replace(/\s*NEW$/, ""));
  for (const title of titles) {
    await panel(page).getByRole("listitem").getByRole("button", { name: title }).click();
    const spotlight = page.getByRole("dialog", { name: title, exact: true });
    await expect(spotlight, title).toBeVisible();
    await expect(ring(page), title).toBeVisible();
    await spotlight.getByRole("button", { name: "All guides" }).click();
  }
  await expect(guideButton(page)).toHaveText("Guide");
});

test("the tour is offered once, and goes through every guide without letting go of the page", async ({ page }) => {
  test.setTimeout(120_000);
  await page.route("https://esi.evetech.net/**/markets/prices/**", (route) =>
    route.fulfill({ json: [{ type_id: 587, average_price: 500_000, adjusted_price: 500_000 }] }),
  );
  await page.goto("/");
  const news = page.getByRole("region", { name: "New: a guide to EVEShip.fit" });
  await news.getByRole("button", { name: "Take the tour" }).click({ timeout: 30_000 });
  await expect(news).toHaveCount(0);
  await expect(step(page, "Pick a hull")).toBeVisible();
  // It has to stay from step to step, or the page flashes.
  await dim(page).evaluate((element) => element.setAttribute("data-first", ""));

  const count = Number((await page.getByText(/^1 of \d+$/).innerText()).split(" ").at(-1));
  for (let index = 1; index <= count; index++) {
    await expect(page.getByText(`${index} of ${count}`, { exact: true })).toBeVisible();
    await expect(ring(page)).toBeVisible();
    await expect(dim(page)).toHaveAttribute("data-first", "");
    if (index < count) await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await page.getByRole("button", { name: "Done" }).click();
  await expect(ring(page)).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Character" })).toBeHidden();
  await expect(guideButton(page)).toHaveText("Guide");

  await page.reload();
  await expect(guideButton(page)).toBeVisible({ timeout: 30_000 });
  await expect(news).toHaveCount(0);
});

test("the tour goes back, skips to a group, and continues where it was", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Take the tour" }).click({ timeout: 30_000 });
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(step(page, "Import a fit")).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(step(page, "Pick a hull")).toBeVisible();
  await page.getByRole("button", { name: "Go to Statistics" }).click();
  await expect(step(page, "Damage profile")).toBeVisible();
  await expect(ring(page)).toBeVisible();
  await page.getByRole("button", { name: "End the tour" }).click();
  await expect(ring(page)).toHaveCount(0);

  await guideButton(page).click();
  await panel(page).getByRole("button", { name: "Continue the tour" }).click();
  await expect(step(page, "Find what fits in a slot")).toBeVisible();
});

test("Not now is remembered, and the guides stay new", async ({ page }) => {
  await page.goto(RIFTER);
  await page.getByRole("button", { name: "Not now" }).click({ timeout: 30_000 });
  await page.reload();
  await expect(guideButton(page)).toHaveText(/^Guide\d+$/, { timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Not now" })).toHaveCount(0);

  await guideButton(page).click();
  await panel(page).getByRole("button", { name: "Mark all as seen" }).click();
  await expect(guideButton(page)).toHaveText("Guide");
});

test("a guide added later is new, and shows by itself", async ({ page }) => {
  await page.goto(RIFTER);
  await guideButton(page).click({ timeout: 30_000 });
  await panel(page).getByRole("button", { name: "Mark all as seen" }).click();
  await page.evaluate(() => {
    for (const key of ["eveshipfit.guidesSeen", "eveshipfit.guidesAnnounced"]) {
      const ids = JSON.parse(localStorage.getItem(key)!) as string[];
      localStorage.setItem(key, JSON.stringify(ids.filter((id) => id !== "damage-profile")));
    }
  });
  await page.reload();

  const news = page.getByRole("region", { name: "New since your last visit" });
  await expect(news).toBeVisible({ timeout: 30_000 });
  await expect(guideButton(page)).toHaveText("Guide1");
  await news.getByRole("button", { name: /^Damage profile/ }).click();
  await expect(page.getByRole("dialog", { name: "Damage profile" })).toBeVisible();
  await expect(guideButton(page)).toHaveText("Guide");
});

test("a guide says so when the fit has nothing to point at", async ({ page }) => {
  await page.goto(RIFTER);
  await guideButton(page).click({ timeout: 30_000 });
  await panel(page).getByRole("searchbox", { name: "Find a feature" }).fill("abyssal module");
  await panel(page)
    .getByRole("button", { name: /^Mutate a module/ })
    .click();
  await expect(page.getByRole("dialog", { name: "Mutate a module or drone" })).toContainText("This fit has none.");
  await expect(ring(page)).toBeHidden();
  // The fit is still the user's.
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Mutate a module or drone" })).toHaveCount(0);
});

test("the tour waits while the user tries what it points at", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Mutate a module or drone");
  await page.getByRole("menuitem", { name: "Mutate" }).click();
  const mutate = page.getByRole("region", { name: /^Mutate / });
  await expect(mutate).toBeVisible();
  await expectWaits(page, "Mutate a module or drone");

  // Escape closes what the user opened, and only then the tour.
  await page.keyboard.press("Escape");
  await expect(mutate).toBeHidden();
  await expectWaits(page, "Mutate a module or drone");

  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(step(page, "Move to and from the cargo")).toBeVisible();
  await expect(dim(page)).not.toHaveCSS("pointer-events", "none");
  await page.keyboard.press("Escape");
  await expect(dim(page)).toHaveCount(0);
});

test("a click next to what a guide points at lights up the page", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Share a fit");
  await expect(ring(page)).toBeVisible();
  await page.mouse.click(5, 400);
  await expectWaits(page, "Share a fit");
});

test("the example fit can be asked for, and the user's fit comes back", async ({ page }) => {
  await page.goto(RIFTER);
  await showGuide(page, "Mutate a module or drone");
  await page.getByRole("button", { name: "Show it in an example fit" }).click();
  await expect(page.getByText("Example Rifter", { exact: true })).toBeVisible();
  await expect(ring(page)).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Mutate" })).toBeVisible();
  await page.getByRole("button", { name: "End the tour" }).click();
  await expect(page.getByText("Example Rifter", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible();
});

test("the example comes back as it was, and the user's fit after it was renamed", async ({ page }) => {
  await page.goto(RIFTER);
  await showGuide(page, "Mutate a module or drone");
  await page.getByRole("button", { name: "Show it in an example fit" }).click();
  await page.getByRole("button", { name: "Go to Undo and share" }).click();
  await page.getByRole("menuitem", { name: "Strip Fitting" }).click();
  await page.getByRole("button", { name: "Go to Modules" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Show it in an example fit" }).click();
  await expect(page.getByRole("button", { name: /^200mm AutoCannon II,/ }).first()).toBeVisible();

  await page.mouse.click(5, 400);
  await page.getByText("Example Rifter", { exact: true }).click();
  const name = page.getByRole("textbox", { name: "Fit Name" });
  await name.fill("Nothing");
  await name.press("Escape");
  await expectWaits(page, "Switch a module on, off or to overheat");
  await page.getByText("Example Rifter", { exact: true }).click();
  await name.fill("Renamed");
  await name.press("Enter");
  await expect(page.getByText("Renamed", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "End the tour" }).click();
  await expect(page.getByText("Rifter", { exact: true })).toBeVisible();
});

test("asking for the example again keeps the fit that was opened last", async ({ page }) => {
  await page.goto(RIFTER);
  await showGuide(page, "Mutate a module or drone");
  const ask = page.getByRole("button", { name: "Show it in an example fit" });
  await ask.click();
  await expect(ring(page)).toBeVisible();
  await paste(page, "[Rifter, Pasted Rifter]\n");
  await expect(page.getByText("Pasted Rifter", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await ask.click();
  await expect(page.getByText("Example Rifter", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "End the tour" }).click();
  await expect(page.getByText("Pasted Rifter", { exact: true })).toBeVisible();
});

test("the card shows next to what it points at from the start", async ({ page }) => {
  await page.goto(RIFTER);
  await guideButton(page).click({ timeout: 30_000 });
  await page.evaluate(() => {
    const seen: number[] = [];
    Object.assign(window, { seen });
    requestAnimationFrame(function look() {
      const card = document.querySelector<HTMLElement>("[data-guide-card][data-placed]");
      if (card) seen.push(Math.round(card.getBoundingClientRect().left));
      requestAnimationFrame(look);
    });
  });
  await panel(page)
    .getByRole("button", { name: /^Price per item/ })
    .click();
  await expect(step(page, "Price per item")).toBeVisible();
  await page.waitForTimeout(400);
  const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
  expect(new Set(seen).size).toBe(1);
});

test("a right-click makes the tour wait", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Copy a module");
  await expect(ring(page)).toBeVisible();
  await page
    .getByRole("button", { name: /^200mm AutoCannon II,/ })
    .first()
    .click({ button: "right" });
  await expectWaits(page, "Copy a module");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expectWaits(page, "Copy a module");
});

test("a guide that is still looking stops when the user goes on", async ({ page }) => {
  await page.route(/esi\.evetech\.net|zkillboard\.com/, (route) => route.abort());
  await page.goto(RIFTER);
  await showGuide(page, "Price per item");
  await page.mouse.click(5, 400);
  await page.getByRole("button", { name: /^Character/ }).click();
  await page.waitForTimeout(1500);
  await expect(page.getByRole("dialog", { name: "Character" })).toBeVisible();
  await expectWaits(page, "Price per item");
});

test("a fit pasted over the example stays", async ({ page }) => {
  await page.goto(RIFTER);
  await showGuide(page, "Mutate a module or drone");
  await page.getByRole("button", { name: "Show it in an example fit" }).click();
  await expect(ring(page)).toBeVisible();
  await paste(page, "[Rifter, Pasted Rifter]\nDamage Control II");
  await page.getByRole("button", { name: "End the tour" }).click();
  await expect(page.getByText("Pasted Rifter", { exact: true })).toBeVisible();
});

/** Pastes `text` as a user does, so on what has the focus. */
async function paste(page: Page, text: string) {
  await page.evaluate((pasted) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", pasted);
    const event = new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true });
    (document.activeElement ?? document.body).dispatchEvent(event);
  }, text);
}

async function showGuide(page: Page, title: string) {
  await guideButton(page).click({ timeout: 30_000 });
  await panel(page).getByRole("listitem").getByRole("button", { name: title }).click();
}

test("a fit can be pasted while the guide about that shows", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Import a fit");
  await expect(ring(page)).toBeVisible();
  await paste(page, "[Rifter, Pasted Rifter]\nDamage Control II");
  await expect(page.getByText("Pasted Rifter", { exact: true })).toBeVisible();
  await expectWaits(page, "Import a fit");
});

test("Mutate points at a drone when no module can be mutated", async ({ page }) => {
  await page.goto("/");
  await expect(guideButton(page)).toBeVisible({ timeout: 30_000 });
  await paste(page, "[Vexor, Drones]\n\n\nHobgoblin II x5");
  await expect(page.getByText("Drones", { exact: true }).first()).toBeVisible();
  await showGuide(page, "Mutate a module or drone");
  await expect(ring(page)).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Mutate" })).toBeVisible();
});

test("a mutated module is still a module to point at", async ({ page }) => {
  await page.goto("/");
  await expect(guideButton(page)).toBeVisible({ timeout: 30_000 });
  await paste(page, "[Rifter, Mutated]\nDamage Control II");
  await page.getByRole("button", { name: /^Damage Control II,/ }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Mutate" }).click();
  await expect(page.getByRole("region", { name: /^Mutate / })).toBeVisible();
  await page.keyboard.press("Escape");
  await showGuide(page, "Copy a module");
  await expect(ring(page)).toBeVisible();
});

test("the news waits while the page says why logging in failed", async ({ page }) => {
  await page.goto("/?error=access_denied&state=x");
  const character = page.getByRole("dialog", { name: "Character" });
  await expect(character).toBeVisible({ timeout: 30_000 });
  const news = page.getByRole("button", { name: "Not now" });
  await expect(news).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(character).toBeHidden();
  await expect(news).toBeVisible();
});

test("Escape stops a guide that is still looking", async ({ page }) => {
  await page.route(/esi\.evetech\.net|zkillboard\.com/, (route) => route.abort());
  await page.goto(RIFTER);
  await showGuide(page, "Price per item");
  await page.waitForTimeout(200);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(1500);
  await expect(page.getByRole("dialog", { name: "Price per item" })).toHaveCount(0);
});

test("the guide does not cover the menu it opened in a short window", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/");
  await showGuide(page, "Strip the fitting");
  const card = (await page.getByRole("dialog", { name: "Strip the fitting" }).boundingBox())!;
  const menu = (await page.getByRole("menu").boundingBox())!;
  const apart =
    card.x + card.width <= menu.x ||
    menu.x + menu.width <= card.x ||
    card.y + card.height <= menu.y ||
    menu.y + menu.height <= card.y;
  expect(apart).toBe(true);
});
