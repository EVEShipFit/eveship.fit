import { FitStore } from "@eveshipfit/fitting";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import { expect, fn, spyOn, waitFor, within } from "storybook/test";

import { ItemBrowser } from "./ItemBrowser";

const localFits = [
  { name: "Kiter", ship: { type_id: 587 }, items: [] },
  {
    name: "Brawler",
    ship: { type_id: 587 },
    items: [{ type_id: 2048, slot: { type: "low", index: 0 }, state: "active" }],
  },
  { name: "Tackle", ship: { type_id: 585 }, items: [] },
];

const meta = {
  component: ItemBrowser,
  decorators: [(Story) => <div style={{ height: 592 }}>{Story()}</div>],
} satisfies Meta<typeof ItemBrowser>;

export default meta;
type Story = StoryObj<typeof meta>;

export const HullsAndFits: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Item Browser" }).getBoundingClientRect().width).toBe(393);
    const tablist = within(canvas.getByRole("tablist"));
    const hullsTab = tablist.getByRole("tab", { name: "Hulls & Fits" });
    const modulesTab = tablist.getByRole("tab", { name: "Modules" });
    const chargesTab = tablist.getByRole("tab", { name: "Charges" });
    const implantsTab = tablist.getByRole("tab", { name: "Implants" });
    const effectsTab = tablist.getByRole("tab", { name: "Effects" });

    await expect(hullsTab).toHaveAttribute("aria-selected", "true");
    await expect(modulesTab).toHaveAttribute("aria-selected", "false");
    await expect(modulesTab).not.toHaveAttribute("aria-disabled");
    await expect(chargesTab).toHaveAttribute("aria-selected", "false");
    await expect(implantsTab).toHaveAttribute("aria-selected", "false");
    await expect(effectsTab).toHaveAttribute("aria-selected", "false");

    const hullsRect = hullsTab.getBoundingClientRect();
    const modulesRect = modulesTab.getBoundingClientRect();
    const chargesRect = chargesTab.getBoundingClientRect();
    const implantsRect = implantsTab.getBoundingClientRect();
    const effectsRect = effectsTab.getBoundingClientRect();
    await expect(modulesRect.top).toBeCloseTo(hullsRect.top, 1);
    await expect(chargesRect.top).toBeCloseTo(hullsRect.top, 1);
    await expect(modulesRect.left).toBeGreaterThan(hullsRect.right);
    await expect(chargesRect.left).toBeGreaterThan(modulesRect.right);
    await expect(implantsRect.top).toBeCloseTo(hullsRect.bottom + 4, 1);
    await expect(effectsRect.top).toBeCloseTo(implantsRect.top, 1);
    await expect(effectsRect.left).toBeGreaterThan(implantsRect.right);
    await expect(implantsRect.width).toBeCloseTo((393 - 4) / 2, 1);
    await expect(effectsRect.width).toBeCloseTo((393 - 4) / 2, 1);

    const hulls = within(canvas.getByRole("list", { name: "Hulls" }));
    await expect(hulls.getByRole("button", { name: "Frigate" })).toHaveAttribute("aria-expanded", "false");
    await expect(hulls.queryByRole("button", { name: /^Minmatar/ })).toBeNull();
  },
};

export const Browse: Story = {
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls().getByRole("button", { name: "Frigate" }));
    await expect(
      hulls()
        .getByRole("button", { name: /^Minmatar/ })
        .querySelector("img"),
    ).not.toBeNull();
    await expect(
      hulls()
        .getByRole("button", { name: /^Non-Empire/ })
        .querySelector("img"),
    ).not.toBeNull();
    await userEvent.click(hulls().getByRole("button", { name: /^Minmatar \[\d+\]$/ }));
    await expect(hulls().getByRole("button", { name: "Rifter" })).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Collapse All Groups" }));
    await expect(hulls().getByRole("button", { name: "Frigate" })).toHaveAttribute("aria-expanded", "false");
    await expect(hulls().queryByRole("button", { name: "Rifter" })).toBeNull();
  },
};

export const BrowseStructures: Story = {
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls().getByRole("button", { name: "Citadel" }));
    await userEvent.click(hulls().getByRole("button", { name: /^Non-Empire \[\d+\]$/ }));
    await expect(hulls().getByRole("button", { name: "Astrahus" })).toBeVisible();
  },
};

/** Search keeps every group with a match, closed, and drops the rest. */
export const Search: Story = {
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "rifter");

    await expect(hulls().getByRole("button", { name: "Frigate" })).toHaveAttribute("aria-expanded", "false");
    await expect(hulls().queryByRole("button", { name: "Battleship" })).toBeNull();
    await userEvent.click(hulls().getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls().getByRole("button", { name: "Minmatar [1]" }));
    await expect(hulls().getByRole("button", { name: "Rifter" })).toBeVisible();

    await userEvent.clear(canvas.getByRole("searchbox", { name: "Search" }));
    await waitFor(() => expect(hulls().getByRole("button", { name: "Battleship" })).toBeVisible());
  },
};

/** Hovering a hull's picture shows its bonuses; the rest of the row does not. */
export const HullBonuses: Story = {
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "rifter");
    await userEvent.click(hulls().getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls().getByRole("button", { name: "Minmatar [1]" }));

    const rifter = hulls().getByRole("button", { name: "Rifter" });
    await userEvent.hover(within(rifter).getByText("Rifter"));
    await expect(canvas.queryByText("Role Bonus:")).toBeNull();

    await userEvent.hover(rifter.querySelector("img")!);
    await waitFor(() => expect(canvas.getByText("Minmatar Frigate bonuses (per skill level):")).toBeVisible());
  },
};

export const SearchKeyboard: Story = {
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    const search = canvas.getByRole("searchbox", { name: "Search" });
    await userEvent.type(search, "rifter");

    await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}");
    await expect(search).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    await expect(hulls().getByRole("button", { name: "Frigate" })).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}{ArrowDown}{ArrowRight}{ArrowDown}");
    await expect(hulls().getByRole("button", { name: "Rifter" })).toHaveFocus();
    await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}");
    await expect(hulls().getByRole("button", { name: "Rifter" })).toHaveFocus();

    await userEvent.keyboard("{Home}{ArrowUp}");
    await expect(search).toHaveFocus();
  },
};

export const Filters: Story = {
  play: async ({ canvas }) => {
    const filters = [
      "Browser Fittings",
      "Personal Fittings",
      "Corporation Fittings",
      "Community Fittings",
      "Alliance Fittings",
      "Current Hull",
      "Skills",
    ];
    for (const name of filters) {
      const filter = canvas.getByRole("button", { name });
      await expect(filter).toHaveAttribute("aria-pressed", "false");
      if (["Browser Fittings", "Personal Fittings", "Current Hull", "Skills"].includes(name)) {
        await expect(filter).not.toHaveAttribute("aria-disabled");
      } else {
        await expect(filter).toHaveAttribute("aria-disabled", "true");
      }
    }
  },
};

/** Current Hull keeps only the hull of the fit. */
export const CurrentHull: Story = {
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    const filter = canvas.getByRole("button", { name: "Current Hull" });

    await userEvent.click(filter);
    await expect(filter).toHaveAttribute("aria-pressed", "true");
    await expect(hulls().queryByRole("button", { name: "Battleship" })).toBeNull();
    await userEvent.click(hulls().getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls().getByRole("button", { name: /^Minmatar/ }));
    await expect(hulls().getByRole("button", { name: "Rifter" })).toBeVisible();
    await expect(hulls().getAllByRole("button", { name: /^Simulate / })).toHaveLength(1);

    await userEvent.click(filter);
    await expect(filter).toHaveAttribute("aria-pressed", "false");
    await waitFor(() => expect(hulls().getByRole("button", { name: "Battleship" })).toBeVisible());
  },
};

/** Simulate Ship starts an empty fit of the hull; a double click does not. */
export const SimulateShip: Story = {
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls().getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls().getByRole("button", { name: /^Minmatar/ }));

    await userEvent.click(hulls().getByRole("button", { name: "Simulate Slasher" }));
    await userEvent.click(canvas.getByRole("button", { name: "Current Hull" }));
    await expect(hulls().getByRole("button", { name: "Slasher" })).toBeVisible();
    await expect(hulls().getAllByRole("button", { name: /^Simulate / })).toHaveLength(1);

    await userEvent.click(canvas.getByRole("button", { name: "Current Hull" }));
    await userEvent.dblClick(hulls().getByRole("button", { name: "Breacher" }));
    await userEvent.click(canvas.getByRole("button", { name: "Current Hull" }));
    await expect(hulls().getByRole("button", { name: "Slasher" })).toBeVisible();
    await expect(hulls().getAllByRole("button", { name: /^Simulate / })).toHaveLength(1);
  },
};

const spaceshipCommand = 3327;
const minmatarFrigate = 3329;

/** Skills keeps the hulls the character can fly. */
export const Skills: Story = {
  parameters: { character: { skills: { [spaceshipCommand]: 1, [minmatarFrigate]: 1 } } },
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(canvas.getByRole("button", { name: "Skills" }));
    await expect(canvas.getByRole("button", { name: "Skills" })).toHaveAttribute("aria-pressed", "true");
    await expect(hulls().queryByRole("button", { name: "Cruiser" })).toBeNull();

    await userEvent.click(hulls().getByRole("button", { name: "Frigate" }));
    await expect(hulls().queryByRole("button", { name: /^Amarr/ })).toBeNull();
    await userEvent.click(hulls().getByRole("button", { name: /^Minmatar/ }));
    await expect(hulls().getByRole("button", { name: "Rifter" })).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Skills" }));
    await waitFor(() => expect(hulls().getByRole("button", { name: "Cruiser" })).toBeVisible());
  },
};

/** A hull with fits saved in the browser opens to them by name, and counts them. */
export const SavedFits: Story = {
  parameters: { localFits },
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls().getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls().getByRole("button", { name: /^Minmatar/ }));

    const rifter = hulls().getByRole("button", { name: "Rifter" });
    await expect(rifter).toHaveAccessibleDescription(
      "Browser Fittings: 2 Personal Fittings: 0 Corporation Fittings: 0 Community Fittings: 0 Alliance Fittings: 0",
    );
    await expect(hulls().getByRole("button", { name: "Simulate Rifter" })).toBeVisible();

    await userEvent.click(rifter);
    const [first, second] = hulls().getAllByRole("button", { name: /^(Brawler|Kiter)$/ });
    await expect(first).toHaveAccessibleName("Brawler");
    await expect(second).toHaveAccessibleName("Kiter");
    await expect(hulls().getAllByRole("img", { name: "Can fly" })).toHaveLength(2);
    await expect(hulls().getByRole("button", { name: "Breacher" })).not.toHaveAccessibleDescription();
  },
};

/** A hull without fits opens to No Item. */
export const NoFits: Story = {
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls().getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls().getByRole("button", { name: /^Minmatar/ }));

    await userEvent.click(hulls().getByRole("button", { name: "Rifter" }));
    await expect(hulls().getByRole("button", { name: "Rifter" })).toHaveAttribute("aria-expanded", "true");
    await expect(hulls().getByRole("button", { name: "No Item" })).toBeVisible();
  },
};

/** Browser Fittings keeps the hulls with a fit saved in the browser. */
export const BrowserFittings: Story = {
  parameters: { localFits },
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(canvas.getByRole("button", { name: "Browser Fittings" }));
    await expect(hulls().queryByRole("button", { name: "Cruiser" })).toBeNull();

    await userEvent.click(hulls().getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls().getByRole("button", { name: /^Minmatar/ }));
    await expect(hulls().getByRole("button", { name: /^Rifter/ })).toBeVisible();
    await expect(hulls().getByRole("button", { name: /^Slasher/ })).toBeVisible();
    await expect(hulls().queryByRole("button", { name: /^Breacher/ })).toBeNull();
  },
};

/** Current Hull keeps the hull of the fit under Browser Fittings, even without fits. */
export const CurrentHullWithoutFits: Story = {
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(canvas.getByRole("button", { name: "Browser Fittings" }));
    await userEvent.click(canvas.getByRole("button", { name: "Current Hull" }));

    await userEvent.click(hulls().getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls().getByRole("button", { name: /^Minmatar/ }));
    await userEvent.click(hulls().getByRole("button", { name: "Rifter" }));
    await expect(hulls().getByRole("button", { name: "No Item" })).toBeVisible();
  },
};

const kiwi = { id: 90000001, name: "Kiwi Pilot" };
const fleetRifter = { name: "Fleet Rifter", ship: { type_id: 587 }, items: [] };

/** Personal Fittings without a logged-in character says they live in EVE. */
export const PersonalFittings: Story = {
  parameters: { localFits },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Personal Fittings" }));
    const hint = within(canvas.getByRole("status"));
    await expect(hint.getByText("Personal Fittings live in EVE")).toBeVisible();
    await expect(hint.getByText(/Log in with EVE Online/)).toBeVisible();
    await expect(canvas.queryByText("No hulls found")).toBeNull();
    await expect(canvas.queryByRole("list", { name: "Hulls" })).toBeNull();
  },
};

const otherPilot = { id: 90000002, name: "Other Pilot" };
const tackleRifter = { name: "Tackle Rifter", ship: { type_id: 587 }, items: [] };

/** Personal Fittings shows the fits of every logged-in character, whoever flies the fit; a fit two have shows once. */
export const PersonalFittingsOfAllCharacters: Story = {
  parameters: {
    localFits,
    esiCharacters: [
      { ...kiwi, fits: [fleetRifter, tackleRifter] },
      { ...otherPilot, fits: [fleetRifter] },
    ],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Personal Fittings" }));
    await expect(canvas.queryByRole("status")).toBeNull();
    const hulls = within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls.getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls.getByRole("button", { name: /^Minmatar/ }));
    const rifter = hulls.getByRole("button", { name: /^Rifter/ });
    await expect(rifter).toHaveAccessibleDescription(
      "Browser Fittings: 2 Personal Fittings: 2 Corporation Fittings: 0 Community Fittings: 0 Alliance Fittings: 0",
    );

    await userEvent.click(rifter);
    const fleet = hulls.getByRole("button", { name: "Fleet Rifter" });
    await expect(fleet).toHaveAccessibleDescription("Personal Fittings: Kiwi Pilot, Other Pilot");
    await expect(fleet.querySelectorAll("img")).toHaveLength(2);
    await expect(hulls.getByRole("button", { name: "Tackle Rifter" })).toHaveAccessibleDescription(
      "Personal Fittings: Kiwi Pilot",
    );
    await expect(hulls.queryByRole("button", { name: "Kiter" })).toBeNull();
  },
};

/** Delete from asks which character, also offering one that cannot delete fits yet. */
export const DeletePersonalFitting: Story = {
  parameters: {
    esiCharacters: [
      { ...kiwi, canWriteFits: true, fits: [fleetRifter] },
      { ...otherPilot, fits: [fleetRifter] },
    ],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Personal Fittings" }));
    const hulls = within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls.getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls.getByRole("button", { name: /^Minmatar/ }));
    await userEvent.click(hulls.getByRole("button", { name: /^Rifter/ }));
    await userEvent.pointer({ keys: "[MouseRight]", target: hulls.getByRole("button", { name: "Fleet Rifter" }) });

    await userEvent.hover(canvas.getByRole("menuitem", { name: "Delete from" }));
    const submenu = within(await waitFor(() => canvas.getByRole("menu", { name: "Delete from" })));
    await expect(submenu.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Kiwi Pilot",
      "Other PilotAllow deleting",
    ]);
    await userEvent.click(submenu.getByRole("menuitem", { name: "Kiwi Pilot" }));
    await expect(canvas.getByRole("dialog")).toHaveTextContent('Delete the fit "Fleet Rifter" from Kiwi Pilot in EVE?');
  },
};

/** With a single character that cannot delete fits yet, Delete from still asks, saying how to allow it. */
export const DeletePersonalFittingViewOnly: Story = {
  parameters: { esiCharacters: [{ ...kiwi, fits: [fleetRifter] }], onLogin: fn() },
  play: async ({ canvas, parameters, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Personal Fittings" }));
    const hulls = within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls.getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls.getByRole("button", { name: /^Minmatar/ }));
    await userEvent.click(hulls.getByRole("button", { name: /^Rifter/ }));
    await userEvent.pointer({ keys: "[MouseRight]", target: hulls.getByRole("button", { name: "Fleet Rifter" }) });

    await userEvent.hover(canvas.getByRole("menuitem", { name: "Delete from" }));
    const submenu = within(await waitFor(() => canvas.getByRole("menu", { name: "Delete from" })));
    await userEvent.click(submenu.getByRole("menuitem", { name: "Kiwi Pilot Allow deleting" }));
    await waitFor(() => expect(parameters.onLogin).toHaveBeenCalledWith("https://login.eveonline.com/"));
    await expect(canvas.queryByRole("dialog")).toBeNull();
  },
};

/** One expired login among others keeps all fits, dims its portrait, and says so above the list. */
export const PersonalFittingsOneExpired: Story = {
  parameters: {
    esiCharacters: [
      { ...kiwi, status: "expired", fits: [fleetRifter] },
      { ...otherPilot, fits: [tackleRifter] },
    ],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Personal Fittings" }));
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Login of Kiwi Pilot expired. Showing fittings from your last visit.",
    );
    const hulls = within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls.getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls.getByRole("button", { name: /^Minmatar/ }));
    await userEvent.click(hulls.getByRole("button", { name: /^Rifter/ }));
    const fleet = hulls.getByRole("button", { name: "Fleet Rifter" });
    await expect(fleet).toHaveAccessibleDescription("Personal Fittings: Kiwi Pilot (login expired)");
    await expect(fleet.querySelector("img")).toHaveAttribute("data-stale");
    await expect(hulls.getByRole("button", { name: "Tackle Rifter" }).querySelector("img")).not.toHaveAttribute(
      "data-stale",
    );
  },
};

/** An EVE character without fits says so, and offers the fits in the browser. */
export const NoPersonalFittings: Story = {
  parameters: { localFits, esiCharacters: [{ ...kiwi, canWriteFits: true }], flying: String(kiwi.id) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Personal Fittings" }));
    const hint = within(canvas.getByRole("status"));
    await expect(hint.getByText("No Personal Fittings")).toBeVisible();
    await expect(hint.getByText(/Right-click a fit and pick/)).toHaveTextContent(/Save to Kiwi Pilot/);
    await expect(canvas.queryByRole("list", { name: "Hulls" })).toBeNull();

    await userEvent.click(hint.getByRole("button", { name: "Show Browser Fittings" }));
    await expect(canvas.getByRole("button", { name: "Browser Fittings" })).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByRole("status")).toHaveTextContent("Kiwi Pilot has no Personal Fittings yet");
    await expect(canvas.getByRole("list", { name: "Hulls" })).toBeVisible();
  },
};

/** An EVE character that can only view fits offers to allow saving. */
export const NoPersonalFittingsViewOnly: Story = {
  parameters: { esiCharacters: [kiwi], flying: String(kiwi.id), onLogin: fn() },
  play: async ({ canvas, parameters, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Personal Fittings" }));
    const hint = within(canvas.getByRole("status"));
    await expect(hint.getByText(/can only view fittings/)).toBeVisible();
    await expect(hint.queryByRole("button", { name: /Show Browser Fittings/ })).toBeNull();

    await userEvent.click(hint.getByRole("button", { name: "Allow saving" }));
    await waitFor(() => expect(parameters.onLogin).toHaveBeenCalledWith("https://login.eveonline.com/"));
  },
};

/** A login without the fittings scope asks to log in again. */
export const PersonalFittingsNoAccess: Story = {
  parameters: { esiCharacters: [{ ...kiwi, canReadFits: false }], flying: String(kiwi.id) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Personal Fittings" }));
    const hint = within(canvas.getByRole("status"));
    await expect(hint.getByText("No access to fittings")).toBeVisible();
    await expect(hint.getByRole("button", { name: "Log in again" })).toBeVisible();
  },
};

/** While EVE sends the fits, Personal Fittings says it is loading them. */
export const PersonalFittingsLoading: Story = {
  parameters: { esiCharacters: [{ ...kiwi, status: "loading" }], flying: String(kiwi.id) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Personal Fittings" }));
    await expect(canvas.getByRole("status")).toHaveTextContent("Loading Kiwi Pilot’s fittings from EVE…");
    await expect(canvas.queryByText("No Personal Fittings")).toBeNull();
  },
};

/** An expired login keeps the fits from last time, with a note above them. */
export const PersonalFittingsExpired: Story = {
  parameters: { esiCharacters: [{ ...kiwi, status: "expired", fits: [fleetRifter] }], flying: String(kiwi.id) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Personal Fittings" }));
    const notice = within(canvas.getByRole("status"));
    await expect(notice.getByText(/expired\. Showing fittings from your last visit\./)).toHaveTextContent(
      "Login of Kiwi Pilot expired. Showing fittings from your last visit.",
    );
    await expect(notice.getByRole("button", { name: "Log in again" })).toBeVisible();

    const hulls = within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls.getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls.getByRole("button", { name: /^Minmatar/ }));
    await userEvent.click(hulls.getByRole("button", { name: /^Rifter/ }));
    await expect(hulls.getByRole("button", { name: "Fleet Rifter" })).toBeVisible();
  },
};

/** When EVE cannot be reached, the fits from last time stay, with a way to try again. */
export const PersonalFittingsFailed: Story = {
  parameters: { esiCharacters: [{ ...kiwi, status: "failed", fits: [fleetRifter] }], flying: String(kiwi.id) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Personal Fittings" }));
    const notice = within(await waitFor(() => canvas.getByRole("status")));
    await waitFor(() => expect(notice.getByText(/EVE could not be reached/)).toBeVisible());
    await expect(notice.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(canvas.getByRole("list", { name: "Hulls" })).toBeVisible();
  },
};

/** A browser fit saves to any EVE character; one that cannot save yet asks to log in first. */
export const SaveToCharacter: Story = {
  parameters: {
    localFits,
    esiCharacters: [
      { ...kiwi, canWriteFits: true },
      { id: 90000002, name: "Other Pilot" },
    ],
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Browser Fittings" }));
    const hulls = within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls.getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls.getByRole("button", { name: /^Minmatar/ }));
    await userEvent.click(hulls.getByRole("button", { name: /^Rifter/ }));
    await userEvent.pointer({ keys: "[MouseRight]", target: hulls.getByRole("button", { name: "Kiter" }) });

    const menu = within(canvas.getByRole("menu"));
    await expect(menu.getByRole("menuitem", { name: "Save to Kiwi Pilot" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Save to Other Pilot Allow saving" })).toBeVisible();
  },
};

/** No match, no list. */
export const NoHullsFound: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "asdasda");

    await expect(canvas.getByText("No hulls found")).toBeVisible();
    await expect(canvas.queryByRole("list", { name: "Hulls" })).toBeNull();
  },
};

/** Search finds fits by their name too. */
export const SearchFits: Story = {
  parameters: { localFits },
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "kiter");
    await userEvent.click(hulls().getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls().getByRole("button", { name: /^Minmatar/ }));
    await userEvent.click(hulls().getByRole("button", { name: "Rifter" }));

    await expect(hulls().getByRole("button", { name: "Kiter" })).toBeVisible();
    await expect(hulls().queryByRole("button", { name: "Brawler" })).toBeNull();
  },
};

/** A fit the character cannot fly gets a red cross; with Skills on, it is left out. */
export const MissingSkills: Story = {
  parameters: { localFits, character: { skills: { [spaceshipCommand]: 1, [minmatarFrigate]: 1 } } },
  play: async ({ canvas, userEvent }) => {
    const hulls = () => within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "rifter");
    await userEvent.click(hulls().getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls().getByRole("button", { name: /^Minmatar/ }));
    await userEvent.click(hulls().getByRole("button", { name: "Rifter" }));
    await expect(hulls().getByRole("img", { name: "Can fly" })).toBeVisible();
    await expect(hulls().getByRole("img", { name: /^Missing skills: \d+$/ })).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Skills" }));
    await expect(hulls().getByRole("button", { name: "Kiter" })).toBeVisible();
    await expect(hulls().queryByRole("button", { name: "Brawler" })).toBeNull();
  },
};

const modules = (canvas: ReturnType<typeof within>) => within(canvas.getByRole("list", { name: "Modules" }));

/** The Modules tab keeps its own search and filters, next to those of Hulls & Fits. */
/** Save keeps the fit in the browser, under its hull; a fit without a name is named first. */
export const SaveFit: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    let dialog = within(canvas.getByRole("dialog", { name: "Save Fit" }));
    await expect(dialog.getByRole("textbox")).toHaveValue("Rifter");
    await expect(dialog.getByRole("textbox")).toHaveFocus();
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await expect(canvas.getByRole("button", { name: "Save" })).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    dialog = within(canvas.getByRole("dialog", { name: "Save Fit" }));
    await userEvent.clear(dialog.getByRole("textbox"));
    await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.type(dialog.getByRole("textbox"), "My Rifter{Enter}");
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await expect(canvas.getByRole("button", { name: "Saved" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Saved" }));
    await expect(canvas.queryByRole("dialog")).toBeNull();

    await userEvent.click(canvas.getByRole("button", { name: "Browser Fittings" }));
    const hulls = within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls.getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls.getByRole("button", { name: /^Minmatar/ }));
    await userEvent.click(hulls.getByRole("button", { name: "Rifter" }));
    await expect(hulls.getByRole("button", { name: "My Rifter" })).toBeVisible();
  },
};

/** Saving over a different fit with the same hull and name asks first. */
export const OverwriteFit: Story = {
  parameters: { localFits, fit: { name: "Brawler", ship: { type_id: 587 }, items: [] } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    const dialog = within(canvas.getByRole("dialog", { name: "Overwrite Fit?" }));
    await expect(dialog.getByText(/"Brawler"/)).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await expect(canvas.getByRole("button", { name: "Save" })).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await userEvent.click(canvas.getByRole("button", { name: "Overwrite" }));
    await expect(canvas.queryByRole("dialog")).toBeNull();
    await expect(canvas.getByRole("button", { name: "Saved" })).toBeVisible();
  },
};

/** Naming a fit after its hull asks before overwriting one saved under that name; Cancel leaves it unnamed. */
export const OverwriteUnnamedFit: Story = {
  parameters: {
    localFits: [
      {
        name: "Rifter",
        ship: { type_id: 587 },
        items: [{ type_id: 2048, slot: { type: "low", index: 0 }, state: "active" }],
      },
    ],
  },
  play: async ({ canvas, userEvent }) => {
    const nameAndSave = async () => {
      await userEvent.click(canvas.getByRole("button", { name: "Save" }));
      await userEvent.click(
        within(canvas.getByRole("dialog", { name: "Save Fit" })).getByRole("button", { name: "Save" }),
      );
      return within(canvas.getByRole("dialog", { name: "Overwrite Fit?" }));
    };
    let dialog = await nameAndSave();
    await expect(dialog.getByText(/"Rifter"/)).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));

    dialog = await nameAndSave();
    await userEvent.click(dialog.getByRole("button", { name: "Overwrite" }));

    await userEvent.click(canvas.getByRole("button", { name: "Browser Fittings" }));
    const hulls = within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls.getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls.getByRole("button", { name: /^Minmatar/ }));
    await expect(hulls.getByRole("button", { name: "Rifter" })).toHaveAccessibleDescription(/^Browser Fittings: 1 /);
  },
};

/** The copy menu puts the fit on the clipboard as EFT or esf/1 text. */
export const CopyFit: Story = {
  play: async ({ canvas, userEvent }) => {
    const writeText = spyOn(navigator.clipboard, "writeText").mockResolvedValue();

    await userEvent.click(canvas.getByRole("button", { name: "Copy" }));
    await userEvent.click(canvas.getByRole("menuitem", { name: "Copy as EFT" }));
    await expect(writeText).toHaveBeenLastCalledWith(expect.stringMatching(/^\[Rifter, /));
    await expect(canvas.queryByRole("menu")).toBeNull();

    await userEvent.click(canvas.getByRole("button", { name: "Copy" }));
    await userEvent.click(canvas.getByRole("menuitem", { name: "Copy as esf/1" }));
    await expect(writeText).toHaveBeenLastCalledWith(expect.stringMatching(/^%esf\/1\nRifter/));
  },
};

/** A refused clipboard shows the fit to copy by hand. */
export const CopyRefused: Story = {
  play: async ({ canvas, userEvent }) => {
    spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Denied"));

    await userEvent.click(canvas.getByRole("button", { name: "Copy" }));
    await userEvent.click(canvas.getByRole("menuitem", { name: "Copy as EFT" }));
    const dialog = within(await canvas.findByRole("dialog", { name: "Copy Fit" }));
    const text = dialog.getByRole<HTMLTextAreaElement>("textbox");
    await expect(text.value).toMatch(/^\[Rifter, /);
    await expect(text).toHaveFocus();
    await expect([text.selectionStart, text.selectionEnd]).toEqual([0, text.value.length]);

    await userEvent.click(dialog.getByRole("button", { name: "Close" }));
    await expect(canvas.queryByRole("dialog")).toBeNull();
  },
};

/** Import starts from what is on the clipboard, and replaces the fit with it. */
export const ImportFit: Story = {
  play: async ({ canvas, userEvent }) => {
    spyOn(navigator.clipboard, "readText").mockResolvedValue("[Slasher, Imported]\n200mm AutoCannon II");

    await userEvent.click(canvas.getByRole("button", { name: "Import…" }));
    const dialog = within(canvas.getByRole("dialog", { name: "Import Fit" }));
    await waitFor(() => expect(dialog.getByRole("textbox")).toHaveValue("[Slasher, Imported]\n200mm AutoCannon II"));
    await userEvent.click(dialog.getByRole("button", { name: "Import" }));
    await expect(canvas.queryByRole("dialog")).toBeNull();

    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await userEvent.type(canvas.getByRole("searchbox"), "imported");
    const hulls = within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls.getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls.getByRole("button", { name: /^Minmatar/ }));
    await userEvent.click(hulls.getByRole("button", { name: "Slasher" }));
    await expect(hulls.getByRole("button", { name: "Imported" })).toBeVisible();
  },
};

/** A fit that does not import says why, and keeps the text to fix it. */
export const ImportError: Story = {
  play: async ({ canvas, userEvent }) => {
    spyOn(navigator.clipboard, "readText").mockRejectedValue(new Error("Denied"));

    await userEvent.click(canvas.getByRole("button", { name: "Import…" }));
    const dialog = within(canvas.getByRole("dialog", { name: "Import Fit" }));
    const text = dialog.getByRole<HTMLTextAreaElement>("textbox");
    await expect(text).toHaveValue("");
    await expect(dialog.getByRole("button", { name: "Import" })).toBeDisabled();

    await userEvent.click(text);
    await userEvent.paste("[Rifter, Broken]\nDamage Contrl II");
    await userEvent.click(dialog.getByRole("button", { name: "Import" }));
    await expect(dialog.getByRole("alert")).toHaveTextContent("Could not import: EFT: unknown type Damage Contrl II");
    await expect(text).toHaveValue("[Rifter, Broken]\nDamage Contrl II");
    await expect(text).toHaveFocus();
    await expect([text.selectionStart, text.selectionEnd]).toEqual([17, 33]);

    await userEvent.type(text, " ");
    await expect(dialog.queryByRole("alert")).toBeNull();
  },
};

function pasteOnPage(text: string) {
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/plain", text);
  const target = document.activeElement ?? document.body;
  return target.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
}

/** Pasting a fit on the page opens it. */
export const PasteFit: Story = {
  args: { pasteToOpen: true },
  play: async ({ canvas, userEvent }) => {
    pasteOnPage("[Slasher, Pasted]\n200mm AutoCannon II");
    await expect(canvas.queryByRole("dialog")).toBeNull();

    await userEvent.click(canvas.getByRole("button", { name: "Save" }));
    await userEvent.type(canvas.getByRole("searchbox"), "pasted");
    const hulls = within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls.getByRole("button", { name: "Frigate" }));
    await userEvent.click(hulls.getByRole("button", { name: /^Minmatar/ }));
    await userEvent.click(hulls.getByRole("button", { name: "Slasher" }));
    await expect(hulls.getByRole("button", { name: "Pasted" })).toBeVisible();
  },
};

/** Pasting something that is not a fit opens Import with the text and why it failed. */
export const PasteError: Story = {
  args: { pasteToOpen: true },
  play: async ({ canvas }) => {
    const readText = spyOn(navigator.clipboard, "readText");
    pasteOnPage("[Rifter, Broken]\nDamage Contrl II");

    const dialog = within(await canvas.findByRole("dialog", { name: "Import Fit" }));
    const text = dialog.getByRole<HTMLTextAreaElement>("textbox");
    await expect(text).toHaveValue("[Rifter, Broken]\nDamage Contrl II");
    await expect(dialog.getByRole("alert")).toHaveTextContent("Could not import: EFT: unknown type Damage Contrl II");
    await expect(text).toHaveFocus();
    await expect([text.selectionStart, text.selectionEnd]).toEqual([17, 33]);
    await expect(readText).not.toHaveBeenCalled();
  },
};

/** Pasting into a text field pastes there. */
export const PasteInSearch: Story = {
  args: { pasteToOpen: true },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("searchbox"));
    await userEvent.paste("[Rifter, Broken]");
    await expect(canvas.getByRole("searchbox")).toHaveValue("[Rifter, Broken]");
    await expect(canvas.queryByRole("dialog")).toBeNull();
  },
};

/** Pasting while a dialog is open leaves the fit alone. */
export const PasteInDialog: Story = {
  args: { pasteToOpen: true },
  play: async ({ canvas, userEvent }) => {
    spyOn(navigator.clipboard, "readText").mockRejectedValue(new Error("Denied"));
    await userEvent.click(canvas.getByRole("button", { name: "Import…" }));
    const dialog = within(canvas.getByRole("dialog", { name: "Import Fit" }));
    dialog.getByRole("button", { name: "Cancel" }).focus();
    await expect(pasteOnPage("[Slasher, Pasted]")).toBe(true);
    await expect(dialog.getByRole("textbox")).toHaveValue("");
  },
};

/** Pasting does nothing unless `pasteToOpen` is set. */
export const PasteOff: Story = {
  play: async ({ canvas }) => {
    await expect(pasteOnPage("[Rifter, Broken]\nDamage Contrl II")).toBe(true);
    await expect(canvas.queryByRole("dialog")).toBeNull();
  },
};

/** Import opens empty when the browser has no clipboard. */
export const ImportNoClipboard: Story = {
  play: async ({ canvas, userEvent }) => {
    spyOn(navigator, "clipboard", "get").mockReturnValue(undefined as never);

    await userEvent.click(canvas.getByRole("button", { name: "Import…" }));
    const dialog = within(canvas.getByRole("dialog", { name: "Import Fit" }));
    await expect(dialog.getByRole("textbox")).toHaveValue("");
  },
};

/** Without a hull, nothing can be saved, copied, fitted or filtered by hull. */
export const NoHullSelected: Story = {
  parameters: { fit: null },
  play: async ({ canvas, userEvent }) => {
    const fit = spyOn(FitStore.prototype, "fit");
    await expect(canvas.getByRole("button", { name: "Save" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "Copy" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "Import…" })).toBeEnabled();

    const currentHull = canvas.getByRole("button", { name: "Current Hull" });
    await expect(currentHull).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(currentHull);
    await expect(currentHull).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    const panel = within(canvas.getByRole("tabpanel"));
    await expect(panel.getByRole("button", { name: "Hull Restrictions" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.type(panel.getByRole("searchbox"), "damage control ii");
    await userEvent.dblClick(modules(canvas).getByRole("button", { name: "Damage Control II" }));
    await expect(fit).not.toHaveBeenCalled();
  },
};

export const Modules: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await expect(canvas.getByRole("tab", { name: "Modules" })).toHaveAttribute("aria-selected", "true");
    await expect(canvas.getByRole("tab", { name: "Hulls & Fits" })).toHaveAttribute("aria-selected", "false");
    await expect(canvas.queryByRole("list", { name: "Hulls" })).toBeNull();
    await expect(modules(canvas).getByRole("button", { name: "Hull & Armor" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    const panel = within(canvas.getByRole("tabpanel"));
    const filterButtons = within(panel.getByRole("group", { name: "Filters" }));
    const filters = [
      "Low Slot",
      "Mid Slot",
      "High Slot",
      "Rig & Subsystem Slots",
      "Drones",
      "Hull Restrictions",
      "Resources",
      "Skills",
    ];
    for (const name of filters) {
      const filter = filterButtons.getByRole("button", { name });
      await expect(filter).toHaveAttribute("aria-pressed", "false");
      if (name === "Resources") await expect(filter).toHaveAttribute("aria-disabled", "true");
      else await expect(filter).not.toHaveAttribute("aria-disabled");
    }

    await userEvent.type(panel.getByRole("searchbox", { name: "Search" }), "damage control");
    await userEvent.click(canvas.getByRole("tab", { name: "Hulls & Fits" }));
    await expect(within(canvas.getByRole("tabpanel")).getByRole("searchbox", { name: "Search" })).toHaveValue("");
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await expect(within(canvas.getByRole("tabpanel")).getByRole("searchbox", { name: "Search" })).toHaveValue(
      "damage control",
    );
  },
};

/** Modules are sorted as EVE does, with faction ones in a folder of their own. */
export const BrowseModules: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.click(modules(canvas).getByRole("button", { name: "Hull & Armor" }));
    await userEvent.click(modules(canvas).getByRole("button", { name: "Remote Armor Repairers" }));
    await userEvent.click(modules(canvas).getByRole("button", { name: "Large" }));

    const large = modules(canvas)
      .getAllByRole("button", { name: /^Large .*Remote Armor Repairer/ })
      .map((row) => row.textContent);
    await expect(large).toEqual([
      "Large Ancillary Remote Armor Repairer",
      "Large Remote Armor Repairer I",
      "Large Coaxial Compact Remote Armor Repairer",
      "Large I-ax Enduring Remote Armor Repairer",
      "Large Solace Scoped Remote Armor Repairer",
      "Large Remote Armor Repairer II",
    ]);
    await expect(modules(canvas).getByRole("button", { name: "Faction & Storyline" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await expect(
      modules(canvas).getByRole("button", { name: "Show Info on Large Remote Armor Repairer I" }),
    ).not.toHaveAttribute("aria-disabled");
  },
};

export const SearchModules: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(within(canvas.getByRole("tabpanel")).getByRole("searchbox"), "damage control ii");

    await expect(modules(canvas).getByRole("button", { name: "Damage Control II" })).toBeVisible();
    await expect(modules(canvas).queryByRole("button", { name: "Damage Control I" })).toBeNull();
    await expect(modules(canvas).queryByRole("button", { name: "Ship Equipment" })).toBeNull();
  },
};

/** Search results by root market group, each a flat list sorted by name. */
export const SearchModulesByRoot: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(within(canvas.getByRole("tabpanel")).getByRole("searchbox"), "bomb");

    const roots = modules(canvas)
      .getAllByRole("button", { name: /^(Ship|Structure) / })
      .map((row) => row.textContent);
    await expect(roots).toEqual(["Ship Equipment", "Structure Equipment", "Structure Modifications"]);

    await userEvent.click(modules(canvas).getByRole("button", { name: "Ship Equipment" }));
    await expect(modules(canvas).queryByRole("button", { name: "Smartbombs" })).toBeNull();
    await expect(modules(canvas).getByRole("button", { name: "Faction & Storyline" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    const smartbombs = modules(canvas)
      .getAllByRole("button", { name: /^(?!Show Info).*Smartbomb/ })
      .map((row) => row.textContent);
    await expect(smartbombs[0]).toBe("'Concussion' Compact Large Graviton Smartbomb");
  },
};

/** A market group without an icon of its own gets a folder. */
export const MarketGroupWithoutIcon: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(within(canvas.getByRole("tabpanel")).getByRole("searchbox"), "launcher");

    const group = modules(canvas).getByRole("button", { name: "Special Edition Assets" });
    await expect(group.querySelector("img")?.getAttribute("src")).toMatch(/\.webp$/);
  },
};

/** No match, no list. */
export const NoModulesFound: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(within(canvas.getByRole("tabpanel")).getByRole("searchbox"), "asdasda");

    await expect(canvas.getByText("No modules found")).toBeVisible();
    await expect(canvas.queryByRole("list", { name: "Modules" })).toBeNull();
  },
};

/** Collapse All closes the groups opened. */
export const CollapseModules: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    const panel = within(canvas.getByRole("tabpanel"));
    await userEvent.click(modules(canvas).getByRole("button", { name: "Hull & Armor" }));
    await expect(modules(canvas).getByRole("button", { name: "Hull & Armor" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    await userEvent.click(panel.getByRole("button", { name: "Collapse All Groups" }));
    await expect(modules(canvas).getByRole("button", { name: "Hull & Armor" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  },
};

/** Slot filters keep what goes in any of the slots pressed. */
export const SlotFilters: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    const panel = within(canvas.getByRole("tabpanel"));
    const filterButtons = within(panel.getByRole("group", { name: "Filters" }));
    await userEvent.type(panel.getByRole("searchbox"), "damage control ii");

    await userEvent.click(filterButtons.getByRole("button", { name: "High Slot" }));
    await expect(canvas.getByText("No modules found")).toBeVisible();
    await userEvent.click(filterButtons.getByRole("button", { name: "Low Slot" }));
    await expect(modules(canvas).getByRole("button", { name: "Damage Control II" })).toBeVisible();

    await userEvent.clear(panel.getByRole("searchbox"));
    await userEvent.click(filterButtons.getByRole("button", { name: "Low Slot" }));
    await userEvent.click(filterButtons.getByRole("button", { name: "High Slot" }));
    await userEvent.click(filterButtons.getByRole("button", { name: "Drones" }));
    await expect(modules(canvas).getByRole("button", { name: "Drones" })).toBeVisible();
    await expect(modules(canvas).queryByRole("button", { name: "Hull & Armor" })).toBeNull();
  },
};

/** Hull Restrictions keeps what the Rifter takes: small rigs, and no drones as it has no drone bay. */
export const HullRestrictions: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    const panel = within(canvas.getByRole("tabpanel"));
    await userEvent.click(panel.getByRole("button", { name: "Hull Restrictions" }));

    await userEvent.type(panel.getByRole("searchbox"), "projectile burst aerator i");
    await expect(modules(canvas).getByRole("button", { name: "Small Projectile Burst Aerator I" })).toBeVisible();
    await expect(modules(canvas).queryByRole("button", { name: "Medium Projectile Burst Aerator I" })).toBeNull();

    await userEvent.clear(panel.getByRole("searchbox"));
    await userEvent.type(panel.getByRole("searchbox"), "warrior");
    await expect(canvas.getByText("No modules found")).toBeVisible();
  },
};

const mechanics = 3392;
const hullUpgrades = 3394;

/** Skills keeps the modules the character can use. */
export const ModuleSkills: Story = {
  parameters: { character: { skills: { [mechanics]: 1, [hullUpgrades]: 1 } } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    const panel = within(canvas.getByRole("tabpanel"));
    await userEvent.click(panel.getByRole("button", { name: "Skills" }));
    await userEvent.type(panel.getByRole("searchbox"), "damage control i");

    await expect(modules(canvas).getByRole("button", { name: "Damage Control I" })).toBeVisible();
    await expect(modules(canvas).queryByRole("button", { name: "Damage Control II" })).toBeNull();
  },
};

export const AtUiScale150: Story = {
  decorators: [(Story) => <div style={{ "--esf-scale": 1.5 } as CSSProperties}>{Story()}</div>],
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Item Browser" }).getBoundingClientRect().width).toBe(589.5);
    const hullsRect = canvas.getByRole("tab", { name: "Hulls & Fits" }).getBoundingClientRect();
    const implantsRect = canvas.getByRole("tab", { name: "Implants" }).getBoundingClientRect();
    const effectsRect = canvas.getByRole("tab", { name: "Effects" }).getBoundingClientRect();
    await expect(hullsRect.height).toBeCloseTo(36, 1);
    await expect(implantsRect.top).toBeCloseTo(hullsRect.bottom + 6, 1);
    await expect(effectsRect.top).toBeCloseTo(implantsRect.top, 1);
    await expect(implantsRect.width).toBeCloseTo((589.5 - 6) / 2, 1);
    await expect(effectsRect.width).toBeCloseTo((589.5 - 6) / 2, 1);
  },
};

const charges = (canvas: ReturnType<typeof within>) => within(canvas.getByRole("list", { name: "Charges" }));

const armed = {
  ship: { type_id: 587 },
  items: [
    { type_id: 10631, slot: { type: "high", index: 1 }, state: "active" },
    { type_id: 2889, slot: { type: "high", index: 0 }, state: "active" },
    { type_id: 2889, slot: { type: "high", index: 2 }, state: "active" },
    { type_id: 2048, slot: { type: "low", index: 0 }, state: "active" },
  ],
};

/** Charges by market group, groups with groups in them first; without modules that load charges, nothing to filter by. */
export const Charges: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Charges" }));
    const panel = within(canvas.getByRole("tabpanel"));
    await expect(within(panel.getByRole("group", { name: "Filters" })).queryAllByRole("button")).toEqual([]);

    const groups = charges(canvas)
      .getAllByRole("button", { expanded: false })
      .map((row) => row.textContent);
    await expect(groups.slice(0, 2)).toEqual(["Command Burst Charges", "Condenser Packs"]);
    await expect(groups.slice(-2)).toEqual(["Structure Guided Bombs", "Special Edition Festival Assets"]);
  },
};

/** A fitted module filters the charges to those it loads, flat; one module at a time. */
export const ChargesForModule: Story = {
  parameters: { fit: armed },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Charges" }));
    const filters = within(within(canvas.getByRole("tabpanel")).getByRole("group", { name: "Filters" }));
    await expect(filters.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual([
      "200mm AutoCannon II",
      "Rocket Launcher II",
    ]);

    await userEvent.click(filters.getByRole("button", { name: "200mm AutoCannon II" }));
    await expect(filters.getByRole("button", { name: "200mm AutoCannon II" })).toHaveAttribute("aria-pressed", "true");
    await expect(charges(canvas).queryByRole("button", { name: "Projectile Ammo" })).toBeNull();
    const rows = charges(canvas)
      .getAllByRole("button", { name: /^(?!Show Info).* S$/ })
      .map((row) => row.textContent);
    await expect(rows.slice(0, 2)).toEqual(["Carbonized Lead S", "Depleted Uranium S"]);
    await expect(rows).toContain("Barrage S");
    await expect(rows).not.toContain("EMP M");
    await expect(charges(canvas).getByRole("button", { name: "Faction & Storyline" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    await userEvent.click(filters.getByRole("button", { name: "Rocket Launcher II" }));
    await expect(filters.getByRole("button", { name: "200mm AutoCannon II" })).toHaveAttribute("aria-pressed", "false");
    await expect(charges(canvas).getByRole("button", { name: "Mjolnir Rocket" })).toBeVisible();
    await expect(charges(canvas).queryByRole("button", { name: "EMP S" })).toBeNull();

    await userEvent.click(filters.getByRole("button", { name: "Rocket Launcher II" }));
    await expect(charges(canvas).getByRole("button", { name: "Missiles" })).toBeVisible();
  },
};

export const SearchCharges: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Charges" }));
    const search = within(canvas.getByRole("tabpanel")).getByRole("searchbox");
    await userEvent.type(search, "emp s");

    await expect(charges(canvas).getByRole("button", { name: "EMP S" })).toBeVisible();
    await expect(charges(canvas).queryByRole("button", { name: "Ammunition & Charges" })).toBeNull();
    await expect(charges(canvas).queryByRole("button", { name: "Projectile Ammo" })).toBeNull();

    await userEvent.type(search, "dasda");
    await expect(canvas.getByText("No charges found")).toBeVisible();
  },
};

const implants = (canvas: ReturnType<typeof within>) => within(canvas.getByRole("list", { name: "Implants" }));

/** Implants and boosters by market group. */
export const Implants: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Implants" }));
    await expect(canvas.getByRole("tab", { name: "Implants" })).toHaveAttribute("aria-selected", "true");
    await expect(canvas.getByRole("tab", { name: "Hulls & Fits" })).toHaveAttribute("aria-selected", "false");
    await expect(canvas.getByRole("tab", { name: "Modules" })).toHaveAttribute("aria-selected", "false");
    await expect(canvas.getByRole("tab", { name: "Charges" })).toHaveAttribute("aria-selected", "false");

    const groups = implants(canvas)
      .getAllByRole("button", { expanded: false })
      .map((row) => row.textContent);
    await expect(groups).toEqual(["Booster", "Implants", "Cerebral Accelerators"]);

    await userEvent.click(implants(canvas).getByRole("button", { name: "Booster" }));
    await expect(implants(canvas).getByRole("button", { name: "Booster Slot 01" })).toBeVisible();
  },
};

export const SearchImplants: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Implants" }));
    const search = within(canvas.getByRole("tabpanel")).getByRole("searchbox");
    await userEvent.type(search, "blue pill");
    await expect(implants(canvas).getByRole("button", { name: "Standard Blue Pill Booster" })).toBeVisible();

    await userEvent.type(search, "dasda");
    await expect(canvas.getByText("No implants found")).toBeVisible();
  },
};

/** Implants and Boosters keep their kind; Skills keeps what the character can use. */
export const ImplantFilters: Story = {
  parameters: { character: { skills: {} } },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Implants" }));
    const panel = within(canvas.getByRole("tabpanel"));
    const filters = within(panel.getByRole("group", { name: "Filters" }));
    await userEvent.type(panel.getByRole("searchbox"), "standard");

    await userEvent.click(filters.getByRole("button", { name: "Boosters" }));
    await expect(implants(canvas).getByRole("button", { name: "Standard Blue Pill Booster" })).toBeVisible();
    await expect(implants(canvas).queryByRole("button", { name: "Neural Boost - Standard" })).toBeNull();

    await userEvent.click(filters.getByRole("button", { name: "Boosters" }));
    await userEvent.click(filters.getByRole("button", { name: "Implants" }));
    await expect(implants(canvas).queryByRole("button", { name: "Standard Blue Pill Booster" })).toBeNull();

    await userEvent.clear(panel.getByRole("searchbox"));
    await userEvent.type(panel.getByRole("searchbox"), "neural boost - basic");
    await expect(implants(canvas).getByRole("button", { name: "Neural Boost - Basic" })).toBeVisible();
    await userEvent.click(filters.getByRole("button", { name: "Skills" }));
    await expect(canvas.getByText("No implants found")).toBeVisible();
  },
};

/** By Slot lists implants, then boosters, by slot number. */
export const ImplantsBySlot: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Implants" }));
    const panel = within(canvas.getByRole("tabpanel"));
    const view = within(panel.getByRole("group", { name: "View" }));
    await expect(view.getByRole("button", { name: "By Market Group" })).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(view.getByRole("button", { name: "By Slot" }));
    await expect(view.getByRole("button", { name: "By Slot" })).toHaveAttribute("aria-pressed", "true");
    const groups = implants(canvas)
      .getAllByRole("button", { expanded: false })
      .map((row) => row.textContent);
    await expect(groups.slice(0, 11)).toEqual([
      "Implant Slot 1",
      "Implant Slot 2",
      "Implant Slot 3",
      "Implant Slot 4",
      "Implant Slot 5",
      "Implant Slot 6",
      "Implant Slot 7",
      "Implant Slot 8",
      "Implant Slot 9",
      "Implant Slot 10",
      "Booster Slot 1",
    ]);

    await userEvent.type(panel.getByRole("searchbox"), "neural boost - basic");
    await expect(implants(canvas).queryByRole("button", { name: "Implant Slot 3" })).toBeNull();
    await expect(implants(canvas).getByRole("button", { name: "Neural Boost - Basic" })).toBeVisible();
  },
};

const effectsList = (canvas: ReturnType<typeof within>) => within(canvas.getByRole("list", { name: "Effects" }));

/** Environment beacons organized by curated category and subgroup, with tooltips and context menu. */
export const Effects: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Effects" }));
    await expect(canvas.getByRole("tab", { name: "Effects" })).toHaveAttribute("aria-selected", "true");
    await expect(canvas.getByRole("tab", { name: "Implants" })).toHaveAttribute("aria-selected", "false");

    const groups = effectsList(canvas)
      .getAllByRole("button", { expanded: false })
      .map((row) => row.textContent);
    await expect(groups).toEqual([
      "Wormholes",
      "Abyssal Weather",
      "Abyssal Hazards & Pylons",
      "Metaliminal & Volatile Storms",
      "Incursions & System Events",
    ]);

    await userEvent.click(effectsList(canvas).getByRole("button", { name: "Wormholes" }));
    await userEvent.click(effectsList(canvas).getByRole("button", { name: "Pulsar" }));
    const pulsar = effectsList(canvas).getByRole("button", { name: "Class 1 Pulsar" });
    await expect(pulsar).toBeVisible();

    await userEvent.hover(pulsar);
    await waitFor(() => expect(canvas.getByText("Shield Capacity: +30%")).toBeVisible());

    await userEvent.pointer({ keys: "[MouseRight]", target: pulsar });
    const menu = within(canvas.getByRole("menu"));
    await expect(menu.getByRole("menuitem", { name: "Show Info" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Apply Effect" })).toBeVisible();
  },
};

/** Category filter toggles and search narrow the Effects tree cleanly. */
export const SearchAndFilterEffects: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Effects" }));
    const panel = within(canvas.getByRole("tabpanel"));
    const filters = within(panel.getByRole("group", { name: "Filters" }));

    await userEvent.click(filters.getByRole("button", { name: "Abyssal Weather" }));
    await expect(filters.getByRole("button", { name: "Abyssal Weather" })).toHaveAttribute("aria-pressed", "true");
    await expect(effectsList(canvas).getByRole("button", { name: "Abyssal Weather" })).toBeVisible();
    await expect(effectsList(canvas).queryByRole("button", { name: "Wormholes" })).toBeNull();

    await userEvent.type(panel.getByRole("searchbox"), "electrical");
    await expect(effectsList(canvas).getByRole("button", { name: "Electrical Weather (Tier 3)" })).toBeVisible();

    await userEvent.clear(panel.getByRole("searchbox"));
    await userEvent.type(panel.getByRole("searchbox"), "no-such-beacon");
    await expect(canvas.getByText("No effects found")).toBeVisible();
  },
};

/** Arrow keys walk between the Effects search box and tree rows. */
export const EffectsKeyboard: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Effects" }));
    const panel = within(canvas.getByRole("tabpanel"));
    const search = panel.getByRole("searchbox");
    await userEvent.type(search, "class 1 pulsar");

    await userEvent.keyboard("{ArrowDown}");
    await expect(effectsList(canvas).getByRole("button", { name: "Wormholes" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    await expect(effectsList(canvas).getByRole("button", { name: "Class 1 Pulsar" })).toHaveFocus();
    await userEvent.keyboard("{Home}{ArrowUp}");
    await expect(search).toHaveFocus();
  },
};
