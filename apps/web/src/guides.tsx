import { canMutate, type BaySlotType, type Engine, type Fit, type FitStore } from "@eveshipfit/fitting";
import type { ReactNode } from "react";

/** What a guide looks in to find what it points at. */
export interface GuidePage {
  engine: Engine;
  store: FitStore;
  /** Aborted when the user goes on before it is found. */
  signal: AbortSignal;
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
  /** Works by hovering, and what that does shows elsewhere on the page: so hovering lights up the page. */
  hover?: boolean;
  /** Needs no fit; the others load an example while there is none. */
  withoutFit?: boolean;
  /** What to say when `find` finds nothing in this fit. */
  missing?: string;
  /** What is missing is not in the fit, so the example fit does not have it either. */
  noExample?: boolean;
  /** Brings what the guide is about into view, opening what it is in; undefined when this fit has none. */
  find: (page: GuidePage) => Promise<Element | undefined>;
}

/** Marks what to pick in an open menu; see Guide.module.css. */
export const MARK = "data-guide-mark";

/**
 * Shown by the guides while there is no fit, or when asked for. Has an empty slot, and what can be mutated on the wheel
 * and in the cargo.
 */
export const EXAMPLE_FIT = `[Rifter, Example Rifter]
Damage Control II
Gyrostabilizer II
Small Armor Repairer II

1MN Afterburner II
Warp Scrambler II
Stasis Webifier I

200mm AutoCannon II, Republic Fleet EMP S
200mm AutoCannon II, Republic Fleet EMP S
200mm AutoCannon II, Republic Fleet EMP S

Small Projectile Burst Aerator I


Stasis Webifier II x1
Nanite Repair Paste x30`;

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
        Find a hull under <b>Hulls & Fits</b>, right-click it and pick <b>Simulate Ship</b>. Dragging it to the wheel
        works too.
      </>
    ),
    words: "ship start new simulate",
    withoutFit: true,
    find: (page) => browserTab(page, "Hulls & Fits"),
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
    withoutFit: true,
    find: (page) => {
      openPanel("Item Browser");
      return waitFor(page, () =>
        [...document.querySelectorAll<HTMLElement>('section[aria-label="Item Browser"] button')].find(
          (button) => button.textContent === "Import…" && isShown(button),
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
    missing: "It works once the fit has an empty slot.",
    find: async () =>
      ["High", "Mid", "Low", "Rig"]
        .map((rack) => find(`[role="button"][aria-label="Empty ${rack} Slot"]`))
        .find((slot) => slot !== undefined),
  },
  {
    id: "preview-module",
    group: "Modules",
    title: "Try a module before you fit it",
    where: "Hover it in the item browser",
    text: "Hover a module in the item browser to see what it would do to your fit. Double-click it to fit it.",
    words: "preview compare add",
    hover: true,
    find: (page) => browserTab(page, "Modules"),
  },
  {
    id: "module-state",
    group: "Modules",
    title: "Switch a module on, off or to overheat",
    where: "Click it on the wheel",
    text: "Click a module to go to its next state: offline, online, active, overheated. Shift-click goes back.",
    words: "overload heat activate offline online state",
    missing: "It works once a module is fitted.",
    find: async (page) => findCharged(page) ?? findModule(page),
  },
  {
    id: "copy-module",
    group: "Modules",
    title: "Copy a module",
    where: "Drag it with Ctrl held",
    text: "Drag a module to another slot with Ctrl held (⌥ on a Mac) to copy it, with its charge.",
    words: "duplicate drag",
    missing: "It works once a module is fitted.",
    find: async (page) => findCharged(page) ?? findModule(page),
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
    missing: "It shows once a module is fitted.",
    find: async (page) => {
      const module = findModule(page);
      return module && (await openMenu(page, module, "Show Info"));
    },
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
    missing: "It shows on what a mutaplasmid works on, such as a Warp Scrambler II. This fit has none.",
    find: async (page) => {
      const module = findModule(page, (item) => isMutable(page.engine, item));
      return module ? openMenu(page, module, "Mutate") : openBayMenu(page, "drone_bay", "Drone Bay");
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
    missing: "It shows once a module is fitted.",
    find: async (page) => {
      const module = findModule(page);
      return module && (await openMenu(page, module, "Move to Cargo"));
    },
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
    missing: "It shows once the cargo has an item that a mutaplasmid works on.",
    find: (page) => openBayMenu(page, "cargo", "Cargo Hold"),
  },
  {
    id: "damage-profile",
    group: "Statistics",
    title: "Damage profile",
    where: "Under Defense, the name next to the ehp",
    text: (
      <>
        The ehp is for this mix of incoming damage. Pick another one here, or make your own with <b>New profile…</b>
      </>
    ),
    words: "ehp tank resistance uniform em thermal kinetic explosive",
    find: async (page) => {
      openPanel("Statistics");
      const picker = await waitFor(page, () => find('button[aria-label^="Damage profile:"]'));
      picker?.scrollIntoView({ block: "center" });
      if (picker !== undefined) openPopover(picker);
      return picker;
    },
  },
  {
    id: "repair-rate",
    group: "Statistics",
    title: "Choose which repair rate shows",
    where: "Under Defense, click the hp/s",
    text: "Click this to see the repair rate of your armor, hull or shield, or how fast the shield recharges.",
    words: "tank boost recharge hp/s rep",
    find: async (page) => {
      openPanel("Statistics");
      await waitFor(page, () => find('section[aria-label="Defense"]'));
      find('section[aria-label="Defense"] button[aria-expanded="false"]')?.click();
      const picker = await waitFor(page, () =>
        find('section[aria-label="Defense"] button[popovertarget]:not([aria-label^="Damage profile:"])'),
      );
      picker?.scrollIntoView({ block: "center" });
      if (picker !== undefined) openPopover(picker);
      return picker;
    },
  },
  {
    id: "ship-bonuses",
    group: "Statistics",
    title: "Ship bonuses",
    where: "Hover the info icon next to the fit's name",
    text: "Hover this icon for the bonuses of the ship. Click it for everything else about the ship.",
    words: "traits role skill hull",
    find: async () =>
      find('button[aria-label="Link Fit"]')?.parentElement?.parentElement?.querySelector(
        'button[aria-label="Show Info"]',
      ) ?? undefined,
  },
  {
    id: "price",
    group: "Statistics",
    title: "Price per item",
    where: "Hover the price below the statistics",
    text: "Hover the price to see what each item costs.",
    words: "isk cost value market",
    missing: "It shows below the statistics once the prices have loaded.",
    noExample: true,
    find: (page) => {
      openPanel("Statistics");
      return waitFor(page, () => {
        const price = find('[aria-label="Estimated Price"]');
        return price?.textContent === "" ? undefined : price;
      });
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
    missing: "It shows once something is fitted.",
    find: async (page) => {
      const ship = find("[data-centre]");
      return ship && (await openMenu(page, ship, "Strip to Cargo"));
    },
  },
  {
    id: "history",
    group: "Undo and share",
    title: "Go back to an earlier step",
    where: "Simulation History, below the wheel",
    text: "Every change you make is a step here. Hover one to see the fit as it was, and click it to go back to it.",
    words: "undo redo revert",
    hover: true,
    find: async () => find('[aria-label="Simulation History"]'),
  },
  {
    id: "share-fit",
    group: "Undo and share",
    title: "Share a fit",
    where: "The link icon next to the fit's name",
    text: "Click this icon to copy a link to your fit. Everyone who opens it sees the same fit.",
    words: "link url copy send",
    find: async () => find('button[aria-label="Link Fit"]'),
  },
  {
    id: "own-skills",
    group: "Characters",
    title: "Use your own skills",
    where: "Character, at the top of the page",
    text: "Log in with EVE Online to see what your fit does with your own skills. Everything stays in your browser.",
    words: "login sso esi account pilot",
    withoutFit: true,
    find: () => openCharacters("Your characters"),
  },
  {
    id: "other-skills",
    group: "Characters",
    title: "Use someone else's skills",
    where: "Character, at the top of the page",
    text: "Add someone by their share link, or by a list of skills copied from the game.",
    words: "import share skillq friend pilot",
    withoutFit: true,
    find: () => openCharacters("Other characters"),
  },
];

function isShown(element: Element): boolean {
  const { width, height } = element.getBoundingClientRect();
  return width > 0 && height > 0 && element.checkVisibility() && element.closest("[inert]") === null;
}

function find(selector: string): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>(selector)].find(isShown);
}

/** What `look` finds, once React has drawn it; undefined when it takes too long, or the user went on. */
async function waitFor<T>({ signal }: GuidePage, look: () => T | undefined): Promise<T | undefined> {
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
  document.querySelector<HTMLElement>(`button[aria-label="${name}"][aria-expanded="false"]`)?.click();
}

async function browserTab(page: GuidePage, name: string): Promise<Element | undefined> {
  openPanel("Item Browser");
  const browser = await waitFor(page, () => find('section[aria-label="Item Browser"]'));
  [...(browser?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])].find((tab) => tab.textContent === name)?.click();
  return browser;
}

type Item = Fit["items"][number];

/** Whether the menu of `item` has Mutate; for what is mutated, it has Edit Mutation instead. */
function isMutable({ sde }: Engine, { type_id, mutation }: Item): boolean {
  const type = sde.type(type_id);
  return type !== undefined && !mutation && canMutate(sde, type);
}

const racks: ReadonlySet<string> = new Set(["high", "medium", "low"]);

/** The first fitted module that `test` takes. */
function findModule({ engine, store }: GuidePage, test: (item: Item) => boolean = () => true): Element | undefined {
  const item = store.getSnapshot().fit.items.find((each) => racks.has(each.slot.type) && test(each));
  const name = item && engine.sde.type(item.type_id)?.name;
  if (name === undefined) return undefined;
  return find(`section[aria-label="Fitting"] [aria-label^="${CSS.escape(name)}, "]`);
}

/** A module with a charge, such as a gun: one to switch on, and to copy. */
function findCharged(page: GuidePage): Element | undefined {
  return findModule(page, (item) => item.charge !== undefined);
}

/** Opens a bay, and the menu of the first item in it that can be mutated; returns the bay's button. */
async function openBayMenu(page: GuidePage, bay: BaySlotType, label: string): Promise<Element | undefined> {
  const { engine, store } = page;
  const button = find(`button[aria-label="${label}"]`);
  const item = store.getSnapshot().fit.items.find((each) => each.slot.type === bay && isMutable(engine, each));
  const name = item && engine.sde.type(item.type_id)?.name;
  if (button === undefined || name === undefined) return undefined;
  button.scrollIntoView({ block: "center" });
  const list = openPopover(button);
  const row = await waitFor(
    page,
    () => list?.querySelector(`button[aria-label="Remove ${CSS.escape(name)}"]`)?.closest("li") ?? undefined,
  );
  return row && (await openMenu(page, row, "Mutate")) && button;
}

/** Right-clicks `element`, and marks `label` in the menu that opens; undefined when it has no such item. */
async function openMenu<T extends Element>(page: GuidePage, element: T, label: string): Promise<T | undefined> {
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
  const item = await waitFor(page, () => find(`[role="menu"]:popover-open [data-label="${label}"]`));
  item?.setAttribute(MARK, "");
  return item && element;
}

/** Opens the popover of `button`. */
function openPopover(button: HTMLElement): HTMLElement | undefined {
  const popover = document.getElementById(button.getAttribute("popovertarget") ?? "");
  if (popover?.matches(":popover-open") === false) popover.showPopover();
  return popover ?? undefined;
}

/** Opens the Character card, and marks the button under the heading `group`. */
async function openCharacters(group: string): Promise<Element | undefined> {
  const card = document.querySelector('dialog[aria-label="Character"]');
  const button = card && find(`[popovertarget="${CSS.escape(card.id)}"]`);
  if (!button) return undefined;
  openPopover(button);
  const heading = [...card.querySelectorAll("h2")].find((each) => each.textContent === group);
  // The last before the line that ends the group: the button to add one.
  let last = heading?.nextElementSibling;
  while (last?.nextElementSibling && last.nextElementSibling.tagName !== "HR") last = last.nextElementSibling;
  last?.setAttribute(MARK, "");
  return button;
}
