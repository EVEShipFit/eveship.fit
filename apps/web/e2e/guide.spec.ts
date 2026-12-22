import { expect, test, type Locator, type Page } from "@playwright/test";

const RIFTER = "/?fit=esf1:CgUIARDLBA";

const guideButton = (page: Page) => page.getByRole("button", { name: /^Guide/ });
const panel = (page: Page) => page.getByRole("dialog", { name: "Guide", exact: true });
const ring = (page: Page) => page.getByTestId("guide-ring");
const dim = (page: Page) => page.getByTestId("guide-dim");
const step = (page: Page, title: string) => page.getByRole("dialog", { name: title, exact: true });
/** On nothing that the tour points at. */
const clickOutside = async (page: Page) => {
  await settled(page);
  await page.mouse.click(5, 400);
};
/** The card is where it goes. */
const settled = (page: Page) => expect(page.locator("[data-guide-moving]")).toHaveCount(0);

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
  await step(page, "Import a fit").getByRole("button", { name: "Back", exact: true }).click();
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

  const news = page.getByRole("region", { name: "New in the guide" });
  await expect(news).toBeVisible({ timeout: 30_000 });
  await expect(guideButton(page)).toHaveText("Guide1");
  await expect(news).toContainText("Damage profile");
  await news.getByRole("button", { name: "Show me" }).click();
  await expect(page.getByRole("dialog", { name: "Damage profile" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(guideButton(page)).toHaveText("Guide");
});

test("only what the tour points at works, and a click elsewhere does nothing", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Mutate a module or drone");
  // Not what it does not point at.
  await page.getByRole("menuitem", { name: "Unfit" }).click();
  await expect(page.getByRole("menuitem", { name: "Mutate" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Warp Scrambler II,/ })).toBeVisible();

  await page.getByRole("menuitem", { name: "Mutate" }).click();
  await expect(page.getByRole("region", { name: /^Mutate / })).toBeVisible();
  await expect(step(page, "Mutate a module or drone")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(step(page, "Mutate an item in the cargo")).toBeVisible();
  await expect(page.getByRole("region", { name: /^Mutate / })).toHaveCount(0);

  await clickOutside(page);
  await settled(page);
  await expect(step(page, "Mutate an item in the cargo")).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Mutate" })).toBeVisible();
});

test("Escape ends the tour, also with something open", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Mutate a module or drone");
  await page.getByRole("menuitem", { name: "Mutate" }).click();
  await expect(page.getByRole("region", { name: /^Mutate / })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dim(page)).toHaveCount(0);
  await expect(page.getByRole("region", { name: /^Mutate / })).toHaveCount(0);
});

test("a click elsewhere keeps the tour, and what was done in it", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Pick a hull");
  await settled(page);
  await page.getByRole("menuitem", { name: "Simulate Ship" }).click();
  await expect(page.getByRole("button", { name: "Empty High Slot" })).toHaveCount(3);
  const box = (await page.getByRole("button", { name: /^Character/ }).boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await clickOutside(page);
  await expect(step(page, "Pick a hull")).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Character" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Empty High Slot" })).toHaveCount(3);
});

test("the button next to the Guide stays in place when the last new guide is seen", async ({ page }) => {
  await page.goto("/");
  await guideButton(page).click({ timeout: 30_000 });
  await panel(page).getByRole("button", { name: "Mark all as seen" }).click();
  await page.evaluate(() => {
    const ids = JSON.parse(localStorage.getItem("eveshipfit.guidesSeen")!) as string[];
    localStorage.setItem("eveshipfit.guidesSeen", JSON.stringify(ids.filter((id) => id !== "other-skills")));
  });
  await page.reload();
  await showGuide(page, "Use your own skills");
  await settled(page);
  const before = await step(page, "Use your own skills").boundingBox();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(step(page, "Use someone else's skills")).toBeVisible();
  await settled(page);
  expect((await step(page, "Use someone else's skills").boundingBox())!.x).toBe(before!.x);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(guideButton(page)).toHaveText("Guide");
});

test("a module can be switched during its guide, and the next one has the example as it was", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Switch a module on, off or to overheat");
  await expect(ring(page)).toBeVisible();
  const gun = page.getByRole("button", { name: /^200mm AutoCannon II,/ }).first();
  await expect(gun).toHaveAccessibleName(/active/i);
  await gun.click();
  await expect(gun).toHaveAccessibleName(/overload/i);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(gun).toHaveAccessibleName(/active/i);
});

test("the tour leaves the user's fit, its link and its history alone", async ({ page }) => {
  await page.goto("/");
  await expect(guideButton(page)).toBeVisible({ timeout: 30_000 });
  await paste(page, "[Vexor, Mine]\nDamage Control II");
  await expect(page.getByText("Mine", { exact: true })).toBeVisible();
  const url = page.url();
  await showGuide(page, "Strip the fitting");
  await expect(page.getByText("Example Rifter", { exact: true })).toBeVisible();
  await page.getByRole("menuitem", { name: "Strip to Cargo" }).click();
  expect(page.url()).toBe(url);
  await page.getByRole("button", { name: "End the tour" }).click();
  await expect(page.getByText("Mine", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Damage Control II,/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "1 of 1", exact: true })).toBeAttached();
  expect(page.url()).toBe(url);
});

test("without a fit, there is none after the tour either", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Strip the fitting");
  await expect(page.getByText("Example Rifter", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "End the tour" }).click();
  await expect(page.getByText("Example Rifter", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/^To start, drag a hull here/)).toBeVisible();
});

test("the tour leaves the user's own window as it was", async ({ page }) => {
  await page.goto("/");
  await expect(guideButton(page)).toBeVisible({ timeout: 30_000 });
  const browser = page.getByRole("region", { name: "Item Browser" });
  await browser.getByRole("searchbox").fill("Thrasher");
  await showGuide(page, "Find what fits in a slot");
  await expect(ring(page)).toBeVisible();
  await page.getByRole("button", { name: "Empty Low Slot" }).click();
  await expect(browser.locator("[aria-pressed=true]")).not.toHaveCount(0);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(step(page, "Try a module before you fit it")).toBeVisible();
  await settled(page);
  await page.getByRole("button", { name: "Back", exact: true }).last().click();
  await expect(step(page, "Find what fits in a slot")).toBeVisible();
  await expect(browser.locator("[aria-pressed=true]")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(browser.getByRole("tab", { name: "Hulls & Fits" })).toHaveAttribute("aria-selected", "true");
  await expect(browser.getByRole("searchbox")).toHaveValue("Thrasher");
});

test("nothing can be imported into the fit of the tour", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Try a module before you fit it");
  await expect(ring(page)).toBeVisible();
  await settled(page);
  await page.getByRole("button", { name: "Import…" }).click();
  await expect(page.locator("dialog:modal")).toHaveCount(0);
  await expect(step(page, "Try a module before you fit it")).toBeVisible();
});

test("a double-click does not end the tour it starts", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Take the tour" }).dblclick({ timeout: 30_000 });
  await expect(ring(page)).toBeVisible();
  await expect(step(page, "Pick a hull")).toBeVisible();
});

test("the tour goes back with the keyboard, step by step", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Switch a module on, off or to overheat");
  await expect(ring(page)).toBeVisible();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(step(page, "Try a module before you fit it")).toBeVisible();
  await settled(page);
  await page.keyboard.press("Enter");
  await expect(step(page, "Find what fits in a slot")).toBeVisible();
});

test("the tour finds its target again in another layout", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Switch a module on, off or to overheat");
  await expect(ring(page)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const gun = page.getByRole("button", { name: /^200mm AutoCannon II,/ }).first();
  await expect(async () => {
    const [light, at] = [(await ring(page).boundingBox())!, (await gun.boundingBox())!];
    expect(Math.abs(light.x + light.width / 2 - (at.x + at.width / 2))).toBeLessThan(3);
    expect(Math.abs(light.y + light.height / 2 - (at.y + at.height / 2))).toBeLessThan(3);
  }).toPass();
});

test("the card is never under what the tour opens", async ({ page }) => {
  test.setTimeout(120_000);
  await page.route("https://esi.evetech.net/**/markets/prices/**", (route) =>
    route.fulfill({ json: [{ type_id: 587, average_price: 500_000, adjusted_price: 500_000 }] }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Take the tour" }).click({ timeout: 30_000 });
  await page.evaluate(() => {
    const covered: string[] = [];
    Object.assign(window, { covered });
    requestAnimationFrame(function look() {
      requestAnimationFrame(look);
      const card = document.querySelector("[data-guide-card]");
      if (!card) return;
      const a = card.getBoundingClientRect();
      for (const open of document.querySelectorAll(":popover-open:not([data-guide-card])")) {
        const b = open.getBoundingClientRect();
        const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        if (!apart && getComputedStyle(open).opacity !== "0") covered.push(card.querySelector("h2")!.textContent);
      }
    });
  });
  const next = page.getByRole("button", { name: "Next", exact: true });
  while (await next.isVisible()) {
    await expect(ring(page)).toBeVisible();
    await settled(page);
    await next.click();
  }
  await settled(page);
  expect(await page.evaluate(() => (window as unknown as { covered: string[] }).covered)).toEqual([]);
});

test("the damage profile guide has the lines in its light", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Damage profile");
  await expect(step(page, "Damage profile")).toContainText("line below each damage type");
  await settled(page);
  const light = (await ring(page).boundingBox())!;
  for (const type of ["EM", "Explosive"]) {
    const line = (await page.getByRole("meter", { name: `Incoming ${type} Damage` }).boundingBox())!;
    expect(line.x).toBeGreaterThan(light.x);
    expect(line.x + line.width).toBeLessThan(light.x + light.width);
    expect(line.y + line.height).toBeLessThan(light.y + light.height);
  }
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

test("a fit pasted during the tour ends it, and opens", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Import a fit");
  await expect(ring(page)).toBeVisible();
  await paste(page, "[Rifter, Pasted Rifter]\nDamage Control II");
  await expect(page.getByText("Pasted Rifter", { exact: true })).toBeVisible();
  await expect(dim(page)).toHaveCount(0);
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

test("the card does not slip away from under a press", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Go back to an earlier step");
  await settled(page);
  // Slow, so the press is while it glides.
  await page.addStyleTag({ content: "[data-guide-card] { transition-duration: 20s !important; }" });
  const next = page.getByRole("button", { name: "Next", exact: true });
  await next.click();
  await expect(step(page, "Share a fit")).toBeVisible();
  await settled(page);
  const { x, y, width, height } = (await next.boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.waitForTimeout(3000);
  await page.mouse.up();
  await expect(step(page, "Use your own skills")).toBeVisible();
});

test("the first guide has no fit, and picks a hull", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Pick a hull");
  await settled(page);
  const browser = page.getByRole("region", { name: "Item Browser" });
  // Not the one of the user's own window, which is hidden.
  const start = page.getByRole("region", { name: "Fitting Window" }).getByText(/^To start, drag a hull here/);
  await expect(browser.getByRole("searchbox")).toHaveValue("Rifter");
  await expect(start).toBeVisible();
  await page.getByRole("menuitem", { name: "Simulate Ship" }).click();
  await expect(page.getByRole("button", { name: "Empty High Slot" })).toHaveCount(3);
  await expect(step(page, "Pick a hull")).toBeVisible();

  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Example Rifter", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).last().click();
  await expect(start).toBeVisible();
  await settled(page);
  await drag(page, browser.getByText("Rifter", { exact: true }), start);
  await expect(page.getByRole("button", { name: "Empty High Slot" })).toHaveCount(3);
  await expect(step(page, "Pick a hull")).toBeVisible();
});

test("modules for the empty slot are unfolded to try", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Try a module before you fit it");
  await settled(page);
  const browser = page.getByRole("region", { name: "Item Browser" });
  await expect(browser.getByRole("button", { name: "Low Slot", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(browser.getByRole("button", { name: "Gyrostabilizer II", exact: true })).toBeAttached();
  await browser.getByRole("button", { name: "Overdrive Injector System II", exact: true }).dblclick();
  await expect(page.getByRole("button", { name: /^Overdrive Injector System II,/ })).toBeVisible();
  await expect(step(page, "Try a module before you fit it")).toBeVisible();
});

test("a module can be copied during its guide", async ({ page }) => {
  await page.goto("/");
  await showGuide(page, "Copy a module");
  await settled(page);
  const guns = page.getByRole("button", { name: /^200mm AutoCannon II,/ });
  await expect(guns).toHaveCount(2);
  await page.keyboard.down("Control");
  await drag(page, guns.last(), page.getByRole("button", { name: "Empty High Slot" }));
  await page.keyboard.up("Control");
  await expect(guns).toHaveCount(3);
  await expect(step(page, "Copy a module")).toBeVisible();
});

for (const [title, item] of [
  ["Compare variations", "Show Info"],
  ["Mutate a module or drone", "Mutate"],
  ["Mutate an item in the cargo", "Mutate"],
] as const)
  test(`the card stays where it is: ${title}`, async ({ page }) => {
    await page.goto("/");
    await showGuide(page, title);
    await settled(page);
    const before = await step(page, title).boundingBox();
    await page.getByRole("menuitem", { name: item, exact: true }).click();
    await expect(page.getByRole("region", { name: /^(Info on|Mutate) / })).toBeVisible();
    if (item === "Show Info") await page.getByRole("tab", { name: "Variations" }).click();
    await page.waitForTimeout(500);
    expect(await step(page, title).boundingBox()).toEqual(before);
  });

/** Drags as slowly as a user does; `dragTo` lets go before the page shows what the drop would do. */
async function drag(page: Page, from: Locator, to: Locator) {
  const [a, b] = [(await from.boundingBox())!, (await to.boundingBox())!];
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 8 });
  await page.waitForTimeout(200);
  await page.mouse.move(x + 2, y + 1);
  await page.waitForTimeout(200);
  await page.mouse.up();
}
