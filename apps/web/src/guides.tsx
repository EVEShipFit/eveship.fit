import type { ReactNode } from "react";

/** What a guide points at. */
export interface Target {
  /** Lit up as one. */
  elements: readonly Element[];
  /** Lit up as well: where the user sees what the first does. Looked up again and again, as that can replace it. */
  also?: () => Element | undefined;
  /** Where something opens once the user does what the guide says; the card stays out of there from the start. */
  room?: readonly DOMRect[];
}

export interface Guide {
  /** Kept in the browser of who has seen it: do not change it, and do not use it again. */
  id: string;
  group: "Start a fit" | "Modules" | "Statistics" | "Undo and share" | "Characters";
  title: string;
  /** Where to find it, in a few words. */
  where: string;
  text: ReactNode;
  /** What else people search for. */
  words: string;
  /** What can be used during the tour of what it points at, as a CSS selector; without one, only what is marked can. */
  live?: string;
  /** What it points at can be dragged during the tour. */
  drags?: boolean;
  /** Shows without a fit, instead of with the example fit. */
  withoutFit?: boolean;
  /** What to say when `find` finds nothing. */
  missing?: string;
  /**
   * Brings what the guide is about into view, opening what it is in. The tour shows the example fit, so this can look
   * for what that has. `signal` is aborted when the user goes on before it is found; `reset` takes back what was done to
   * the example fit.
   */
  find: (signal: AbortSignal, reset: () => void) => Promise<Target | undefined>;
}

/** In the example fit twice, with a charge, and next to an empty slot: so one to switch on, and to copy. */
const GUN = "200mm AutoCannon II";

/** Marks what to pick in an open menu, which then works; see Guide.module.css. */
export const MARK = "data-guide-mark";

/**
 * Every guide, in the order of the Guide and its tour: as one makes a fit, and logging in last, as that leaves the page.
 * To add one, add it here, next to its group: it is new to everyone who has not seen it.
 * The end-to-end tests check that each finds what it points at in the example fit.
 */
export const guides: readonly Guide[] = [
  {
    id: "pick-hull",
    group: "Start a fit",
    title: "Pick a hull",
    where: "Right-click a hull in the item browser",
    text: (
      <>
        Search for a hull under <b>Hulls & Fits</b>, right-click it and pick <b>Simulate Ship</b>. Dragging it to the
        wheel works too.
      </>
    ),
    words: "ship start new simulate",
    drags: true,
    withoutFit: true,
    find: async (signal) => {
      const browser = await browserTab(signal, "Hulls & Fits");
      await searchFor(browser, "Rifter");
      const race = await unfold(signal, browser, ["Frigate", "Minmatar"]);
      const hull = await waitFor(signal, () => rowIn(race, "Rifter"));
      return only(await openMenu(signal, hull, "Simulate Ship"), wheel);
    },
  },
  {
    id: "import-fit",
    group: "Start a fit",
    title: "Import a fit",
    where: "Import…, or paste it anywhere on the page",
    text: (
      <>
        Copy a fit from the game, Pyfa or a killmail, and paste it anywhere on this page. <b>Import…</b> does the same.
      </>
    ),
    words: "eft paste clipboard load zkillboard esi",
    find: async (signal) => {
      openPanel("Item Browser");
      return only(
        await waitFor(signal, () =>
          [...document.querySelectorAll<HTMLElement>('section[aria-label="Item Browser"] button')].find(
            (button) => button.textContent === "Import…" && isShown(button),
          ),
        ),
      );
    },
  },
  {
    id: "slot-filter",
    group: "Modules",
    title: "Find what fits in a slot",
    where: "Click an empty slot",
    text: "Click an empty slot, and the item browser shows only what fits in it.",
    words: "filter search empty high mid low rig",
    live: "*",
    find: async (signal) => {
      const browser = await modulesTab(signal);
      return only(await waitFor(signal, () => find('[role="button"][aria-label="Empty Low Slot"]')), () => browser);
    },
  },
  {
    id: "preview-module",
    group: "Modules",
    title: "Try a module before you fit it",
    where: "Hover it in the item browser",
    text: "These modules fit in the empty low slot. Hover one to see what it would do to your fit, and double-click it to fit it.",
    words: "preview compare add",
    live: '[role="tabpanel"]',
    find: async (signal) => {
      const browser = await modulesTab(signal);
      press(findIn(browser, 'button[aria-label="Low Slot"]'));
      await drawn();
      // Some that show well in the statistics.
      const speed = await unfold(signal, browser, ["Propulsion", "Propulsion Upgrades", "Overdrives"]);
      await unfold(signal, browser, ["Turrets & Launchers", "Weapon Upgrades", "Gyrostabilizers"]);
      scrollListTo(speed?.parentElement?.closest("li"));
      const also = await statistics(signal);
      return only(browser, () => also);
    },
  },
  {
    id: "module-state",
    group: "Modules",
    title: "Switch a module on, off or to overheat",
    where: "Click it on the wheel",
    text: "Click a module to go to its next state: offline, online, active, overheated. Shift-click goes back.",
    words: "overload heat activate offline online state",
    live: "*",
    find: async (signal) => {
      const gun = await module(signal, GUN);
      gun?.scrollIntoView({ block: "center" });
      return gun && { elements: [gun], room: await roomForTooltip(gun) };
    },
  },
  {
    id: "copy-module",
    group: "Modules",
    title: "Copy a module",
    where: "Drag it with Ctrl held",
    text: "Hold Ctrl (⌥ on a Mac) and drag a module to another slot to copy it, with its charge.",
    words: "duplicate drag",
    drags: true,
    find: async (signal) => {
      const empty = await waitFor(signal, () => find('[role="button"][aria-label="Empty High Slot"]'));
      const guns = findAll(`section[aria-label="Fitting"] [aria-label^="${GUN}, "]`);
      empty?.scrollIntoView({ block: "center" });
      // The slots, as what is in them changes.
      const slots = [guns.at(-1), empty].flatMap((each) => each?.parentElement ?? []);
      const [gun, copy] = slots.map((slot) => slot.getBoundingClientRect());
      if (gun === undefined || copy === undefined) return undefined;
      const room = await roomForTooltip(guns.at(-1)!);
      // The copy has one too.
      const next = room.map(
        ({ x, y, width, height }) => new DOMRect(x + copy.x - gun.x, y + copy.y - gun.y, width, height),
      );
      return { elements: slots, room: [...room, ...next] };
    },
  },
  {
    id: "move-to-cargo",
    group: "Modules",
    title: "Move to and from the cargo",
    where: "Right-click a module, or drag it",
    text: (
      <>
        Right-click a module and pick <b>Move to Cargo</b>, or drag it there. Double-click it in the cargo to fit it
        again.
      </>
    ),
    words: "swap refit unfit hold",
    find: async (signal) => only(await openMenu(signal, await module(signal, "Gyrostabilizer II"), "Move to Cargo")),
  },
  {
    id: "variations",
    group: "Modules",
    title: "Compare variations",
    where: "Right-click a module, Show Info, Variations",
    text: (
      <>
        Right-click a module, pick <b>Show Info</b> and then <b>Variations</b>. Hover one to see what it changes, and
        double-click it to fit it instead.
      </>
    ),
    words: "meta faction tech alternatives replace",
    find: (signal, reset) =>
      withRoom(signal, reset, async () => openMenu(signal, await module(signal, "Damage Control II"), "Show Info")),
  },
  {
    id: "mutate",
    group: "Modules",
    title: "Mutate a module or drone",
    where: "Right-click it, pick Mutate",
    text: (
      <>
        Right-click a module, or a drone in the drone bay, and pick <b>Mutate</b>. Then choose a mutaplasmid and set
        each attribute.
      </>
    ),
    words: "mutation mutaplasmid abyssal roll",
    find: (signal, reset) =>
      withRoom(signal, reset, async () => openMenu(signal, await module(signal, "Warp Scrambler II"), "Mutate")),
  },
  {
    id: "mutate-cargo",
    group: "Modules",
    title: "Mutate an item in the cargo",
    where: "Open the Cargo Hold, right-click an item",
    text: (
      <>
        Open the Cargo Hold, right-click an item and pick <b>Mutate</b>.
      </>
    ),
    words: "mutation mutaplasmid abyssal roll",
    find: (signal, reset) =>
      withRoom(signal, reset, async () => {
        const button = await waitFor(signal, () => find('button[aria-label="Cargo Hold"]'));
        button?.scrollIntoView({ block: "center" });
        const list = button && openPopover(button);
        const item = await waitFor(
          signal,
          () => list?.querySelector('button[aria-label="Remove Stasis Webifier II"]')?.closest("li") ?? undefined,
        );
        await openMenu(signal, item, "Mutate");
        return button;
      }),
  },
  {
    id: "damage-profile",
    group: "Statistics",
    title: "Damage profile",
    where: "Under Defense, next to the ehp",
    text: (
      <>
        The ehp is for a mix of incoming damage. The line below each damage type shows its part in that mix; in{" "}
        <b>Uniform</b> all four are as long. Click the name to pick another mix, or to make your own.
      </>
    ),
    words: "ehp tank resistance uniform lines bars em thermal kinetic explosive",
    live: "*",
    find: async (signal) => {
      const defense = await openDefense(signal);
      const picker = defense?.querySelector('button[aria-label^="Damage profile:"]');
      const lines = [...(defense?.querySelectorAll('[role="meter"][aria-label^="Incoming "]') ?? [])];
      if (!picker || lines.length === 0) return undefined;
      picker.scrollIntoView({ block: "center" });
      return { elements: [picker, ...lines] };
    },
  },
  {
    id: "repair-rate",
    group: "Statistics",
    title: "Choose which repair rate shows",
    where: "Under Defense, click the hp/s",
    text: "Click this to see the repair rate of your armor, hull or shield, or how fast the shield recharges.",
    words: "tank boost recharge hp/s rep",
    live: "*",
    find: async (signal) => {
      const defense = await openDefense(signal);
      const picker = defense?.querySelector<HTMLElement>('button[popovertarget]:not([aria-label^="Damage profile:"])');
      if (!picker) return undefined;
      picker.scrollIntoView({ block: "center" });
      openPopover(picker);
      return only(picker);
    },
  },
  {
    id: "ship-bonuses",
    group: "Statistics",
    title: "Ship bonuses",
    where: "Hover the info icon next to the fit's name",
    text: "Hover this icon for the bonuses of the ship. Click it for everything else about the ship.",
    words: "traits role skill hull",
    live: "*",
    find: async (signal) => {
      const link = await waitFor(signal, () => find('button[aria-label="Link Fit"]'));
      return only(hover(link?.parentElement?.parentElement?.querySelector('button[aria-label="Show Info"]')));
    },
  },
  {
    id: "price",
    group: "Statistics",
    title: "Price per item",
    where: "Hover the price below the statistics",
    text: "Hover the price to see what each item costs.",
    words: "isk cost value market",
    missing: "It shows below the statistics once the prices have loaded.",
    find: async (signal) => {
      openPanel("Statistics");
      const price = await waitFor(signal, () => {
        const shown = find('[aria-label="Estimated Price"]');
        return shown?.textContent === "" ? undefined : shown;
      });
      price?.scrollIntoView({ block: "center" });
      return only(hover(price));
    },
  },
  {
    id: "strip",
    group: "Undo and share",
    title: "Strip the fitting",
    where: "Right-click the ship in the wheel",
    text: (
      <>
        Right-click the ship. <b>Strip Fitting</b> takes everything off, and <b>Strip to Cargo</b> keeps it in the
        cargo.
      </>
    ),
    words: "remove all clear empty unfit",
    find: async (signal) => {
      const ship = await waitFor(signal, () => find("[data-centre]"));
      return only(await openMenu(signal, ship, "Strip to Cargo"));
    },
  },
  {
    id: "history",
    group: "Undo and share",
    title: "Go back to an earlier step",
    where: "Simulation History, below the wheel",
    text: "Every change you make is a step here. Hover one to see the fit as it was, and click it to go back to it.",
    words: "undo redo revert",
    live: "*",
    find: async (signal) => {
      const also = await statistics(signal);
      return only(await waitFor(signal, () => find('[aria-label="Simulation History"]')), () => also);
    },
  },
  {
    id: "share-fit",
    group: "Undo and share",
    title: "Share a fit",
    where: "The link icon next to the fit's name",
    text: "Click this icon to copy a link to your fit. Everyone who opens it sees the same fit.",
    words: "link url copy send",
    find: async (signal) => only(await waitFor(signal, () => find('button[aria-label="Link Fit"]'))),
  },
  {
    id: "own-skills",
    group: "Characters",
    title: "Use your own skills",
    where: "Character, at the top of the page",
    text: "Log in with EVE Online to see what your fit does with your own skills. Everything stays in your browser.",
    words: "login sso esi account pilot",
    find: async () => only(openCharacters("Your characters")),
  },
  {
    id: "other-skills",
    group: "Characters",
    title: "Use someone else's skills",
    where: "Character, at the top of the page",
    text: "Add someone by their share link, or by a list of skills copied from the game.",
    words: "import share skillq friend pilot",
    find: async () => only(openCharacters("Other characters")),
  },
];

function isShown(element: Element): boolean {
  const { width, height } = element.getBoundingClientRect();
  return width > 0 && height > 0 && element.checkVisibility() && element.closest("[inert]") === null;
}

/** The wheel, when all of it is on the screen. */
function wheel(): Element | undefined {
  const shown = find('section[aria-label="Fitting"]');
  const top = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
  const box = shown?.getBoundingClientRect();
  return box && box.top >= top && box.bottom <= innerHeight ? shown : undefined;
}

function findAll(selector: string, scope: ParentNode = document): HTMLElement[] {
  return [...scope.querySelectorAll<HTMLElement>(selector)].filter(isShown);
}

function find(selector: string): HTMLElement | undefined {
  return findAll(selector)[0];
}

function findIn(scope: ParentNode | undefined, selector: string): HTMLElement | undefined {
  return scope && findAll(selector, scope)[0];
}

/** Lets React draw what was just done. */
const drawn = () => new Promise((resolve) => setTimeout(resolve, 20));

/** Closes what a guide opened, and all else that is over the page. */
export function tidy() {
  for (const marked of document.querySelectorAll(`[${MARK}]`)) marked.removeAttribute(MARK);
  for (const open of document.querySelectorAll<HTMLElement>(":popover-open:not([data-guide-card])")) open.hidePopover();
}

/** What a guide that points at one element gives. */
function only(element: Element | undefined, also?: Target["also"]): Target | undefined {
  return element && { elements: [element], also };
}

const openTooltips = () => [...document.querySelectorAll<HTMLElement>('[popover="hint"]:popover-open')];

/** Clicks a button that has a tooltip, without that. */
function press(button: HTMLElement | undefined) {
  button?.click();
  for (const tooltip of openTooltips()) tooltip.hidePopover();
}

/** Where the tooltip of `element` goes, which the user sees when using it; shows it out of sight, as the guide is still looking. */
async function roomForTooltip(element: Element): Promise<DOMRect[]> {
  hover(element);
  await drawn();
  const tooltips = openTooltips();
  const room = tooltips.map((tooltip) => tooltip.getBoundingClientRect());
  for (const tooltip of tooltips) tooltip.hidePopover();
  return room;
}

/** What `look` finds, once React has drawn it; undefined when it takes too long, or the user went on. */
async function waitFor<T>(signal: AbortSignal, look: () => T | undefined): Promise<T | undefined> {
  const until = performance.now() + 1000;
  while (!signal.aborted) {
    const found = look();
    if (found !== undefined || performance.now() >= until) return found;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return undefined;
}

/** Slides out the item browser or statistics; they are always there when the layout is stacked. */
function openPanel(name: "Item Browser" | "Statistics") {
  find(`button[aria-label="${name}"][aria-expanded="false"]`)?.click();
}

async function browserTab(signal: AbortSignal, name: string): Promise<Element | undefined> {
  openPanel("Item Browser");
  const browser = await waitFor(signal, () => find('section[aria-label="Item Browser"]'));
  [...(browser?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])].find((tab) => tab.textContent === name)?.click();
  return browser;
}

/** The modules, without what an earlier guide left: a filter, a search or what it unfolded. */
async function modulesTab(signal: AbortSignal): Promise<Element | undefined> {
  const browser = await browserTab(signal, "Modules");
  if (browser === undefined) return undefined;
  await waitFor(signal, () => find('ul[aria-label="Modules"]'));
  for (const filter of findAll('[role="tabpanel"] [aria-pressed="true"]', browser)) press(filter);
  press(findIn(browser, 'button[aria-label="Collapse All Groups"]'));
  await searchFor(browser, "");
  return browser;
}

/** Types `text` in the search field of the tab that shows. */
async function searchFor(browser: Element | undefined, text: string) {
  const field = findIn(browser, 'input[type="search"]') as HTMLInputElement | undefined;
  if (field !== undefined && field.value !== text) {
    // React only sees a value that is set past its own setter.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  await drawn();
}

/** The row of a group in the item browser, without how many it has. */
function rowIn(scope: ParentNode | undefined, name: string): HTMLElement | undefined {
  return (scope ? findAll('[role="button"][aria-expanded]', scope) : []).find((row) =>
    [...row.querySelectorAll("span")].some((span) => span.textContent.replace(/ \[\d+\]$/, "") === name),
  );
}

/** Scrolls the list of the item browser, and not the page, to have `group` at its top. */
function scrollListTo(group: Element | null | undefined) {
  let list = group?.parentElement;
  while (list && list.scrollHeight <= list.clientHeight) list = list.parentElement;
  if (!group || !list?.closest('[role="tabpanel"]')) return;
  list.scrollTop += group.getBoundingClientRect().top - list.getBoundingClientRect().top;
}

/** Opens a group in the item browser, by the names of the groups it is in; gives the group with all in it. */
async function unfold(
  signal: AbortSignal,
  browser: Element | undefined,
  path: readonly string[],
): Promise<Element | undefined> {
  let group = browser;
  for (const name of path) {
    const row = await waitFor(signal, () => rowIn(group, name));
    if (row?.getAttribute("aria-expanded") === "false") row.click();
    group = row?.closest("li") ?? undefined;
  }
  return group;
}

function statistics(signal: AbortSignal): Promise<Element | undefined> {
  openPanel("Statistics");
  return waitFor(signal, () => find('section[aria-label="Statistics"]'));
}

/** The defense in the statistics, folded open. */
async function openDefense(signal: AbortSignal): Promise<Element | undefined> {
  openPanel("Statistics");
  const defense = await waitFor(signal, () => find('section[aria-label="Defense"]'));
  defense?.querySelector<HTMLElement>('button[aria-expanded="false"]')?.click();
  return waitFor(signal, () => (defense?.querySelector('[role="meter"]') ? defense : undefined));
}

/** The first module of this name on the wheel. */
function module(signal: AbortSignal, name: string): Promise<Element | undefined> {
  return waitFor(signal, () => find(`section[aria-label="Fitting"] [aria-label^="${name}, "]`));
}

/** Shows the tooltip of `element`. */
function hover(element: Element | null | undefined): Element | undefined {
  element?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
  return element ?? undefined;
}

/** Right-clicks `element`, and marks `label` in the menu that opens; undefined when it has no such item. */
async function openMenu(
  signal: AbortSignal,
  element: Element | undefined,
  label: string,
): Promise<Element | undefined> {
  if (element === undefined || signal.aborted) return undefined;
  element.scrollIntoView({ block: "center" });
  const { left, top, width, height } = element.getBoundingClientRect();
  element.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      button: 2,
      clientX: left + width / 2,
      clientY: top + height / 2,
    }),
  );
  const item = await waitFor(signal, () => find(`[role="menu"]:popover-open [data-label="${label}"]`));
  item?.setAttribute(MARK, "");
  return item && element;
}

/**
 * What a guide that has `open` open a menu gives, with room for what picking the marked item shows: it does that once,
 * out of sight as the guide is still looking, so the card is already out of its way.
 */
async function withRoom(
  signal: AbortSignal,
  reset: () => void,
  open: () => Promise<Element | undefined>,
): Promise<Target | undefined> {
  await open();
  if (signal.aborted) return undefined;
  document.querySelector<HTMLElement>(`[${MARK}]`)?.click();
  const card = await waitFor(signal, () => find('section[popover="auto"]:popover-open'));
  const room: DOMRect[] = [];
  if (card !== undefined) {
    await drawn();
    room.push(card.getBoundingClientRect());
    const tabs = findAll('[role="tab"]', card);
    if (tabs.length > 1) {
      tabs.at(-1)!.click();
      await drawn();
      room.push(card.getBoundingClientRect());
    }
  }
  tidy();
  if (signal.aborted) return undefined;
  reset();
  await drawn();
  const element = await open();
  return element && { elements: [element], room };
}

/** Opens the popover of `button`. */
function openPopover(button: HTMLElement): HTMLElement | undefined {
  const popover = document.getElementById(button.getAttribute("popovertarget") ?? "");
  if (popover?.matches(":popover-open") === false) popover.showPopover();
  return popover ?? undefined;
}

/** Opens the Character card, and marks the button under the heading `group`. */
function openCharacters(group: string): Element | undefined {
  const card = document.querySelector('dialog[aria-label="Character"]');
  const button = card && find(`[popovertarget="${CSS.escape(card.id)}"]`);
  if (!button) return undefined;
  openPopover(button);
  const heading = [...card.querySelectorAll("h2")].find((each) => each.textContent === group);
  // After who is in the group, or a text: the button to add one.
  heading?.nextElementSibling?.nextElementSibling?.setAttribute(MARK, "");
  return button;
}
