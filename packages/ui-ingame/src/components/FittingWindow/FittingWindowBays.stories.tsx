import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, waitFor, within } from "storybook/test";

import { ItemBrowser } from "../ItemBrowser/ItemBrowser";
import { ShipStatistics } from "../ShipStatistics/ShipStatistics";
import { dragAndDrop, refuses } from "./dragAndDrop";
import { FittingWindow } from "./FittingWindow";
import { keepstar, nyx, rifter, types } from "./storyFits";

const meta = {
  component: FittingWindow,
} satisfies Meta<typeof FittingWindow>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Anything dropped on the cargo hold goes in it, and drones on the drone bay; a charge nothing loads goes nowhere else. */
export const DropOnBays: Story = {
  args: { browser: <ItemBrowser /> },
  parameters: { fit: { ship: { type_id: types.Tristan }, items: [] } },
  play: async ({ canvas, userEvent }) => {
    const hold = canvas.getByRole("button", { name: "Cargo Hold" });
    const droneBay = canvas.getByRole("button", { name: "Drone Bay" });
    const history = within(canvas.getByRole("group", { name: "Simulation History" }));
    const step = () => history.getByRole("button", { current: true });
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    const search = canvas.getByRole("searchbox", { name: "Search" });

    await userEvent.type(search, "hobgoblin ii");
    const hobgoblin = canvas.getByRole("button", { name: "Hobgoblin II" });
    const dragged = new DataTransfer();
    await fireEvent.dragStart(hobgoblin, { dataTransfer: dragged });
    await waitFor(async () => {
      await fireEvent.dragEnter(droneBay, { dataTransfer: dragged });
      await expect(droneBay).toHaveTextContent("5.0/40.0m3");
    });
    await fireEvent.dragLeave(droneBay, { dataTransfer: dragged });
    await expect(droneBay).toHaveTextContent("0.0/40.0m3");
    await fireEvent.dragEnd(hobgoblin, { dataTransfer: dragged });

    await dragAndDrop(canvas.getByRole("button", { name: "Hobgoblin II" }), droneBay);
    await expect(droneBay).toHaveTextContent("5.0/40.0m3");
    await dragAndDrop(canvas.getByRole("button", { name: "Hobgoblin II" }), hold);
    await expect(step()).toHaveAccessibleName("3 of 3");

    await userEvent.clear(search);
    await userEvent.type(search, "damage control ii");
    const damageControl = canvas.getByRole("button", { name: "Damage Control II" });
    await refuses(damageControl, droneBay);
    await dragAndDrop(damageControl, hold);

    await userEvent.click(canvas.getByRole("tab", { name: "Charges" }));
    const chargeSearch = canvas.getByRole("searchbox", { name: "Search" });
    await userEvent.type(chargeSearch, "emp s");
    await userEvent.dblClick(canvas.getByRole("button", { name: "EMP S" }));
    await expect(step()).toHaveAccessibleName("4 of 4");
    await dragAndDrop(canvas.getByRole("button", { name: "EMP S" }), hold);
    await expect(step()).toHaveAccessibleName("5 of 5");

    await userEvent.click(hold);
    const list = await canvas.findByRole("list", { name: "Cargo Hold" });
    await expect(
      within(list)
        .getAllByRole("spinbutton")
        .map((count) => count.getAttribute("aria-label")),
    ).toEqual(["Number of Damage Control II", "Number of EMP S", "Number of Hobgoblin II"]);
  },
};

/** Clicking the cargo hold lists what is in it, if anything; each count, removal and Remove All is one step. */
export const CargoHold: Story = {
  parameters: {
    fit: {
      ...rifter,
      items: [
        ...rifter.items,
        { type_id: types["EMP S"], slot: { type: "cargo" }, quantity: 200, state: "offline" },
        { type_id: types["Hobgoblin II"], slot: { type: "cargo" }, quantity: 2, state: "offline" },
      ],
    },
  },
  play: async ({ canvas, userEvent }) => {
    const hold = canvas.getByRole("button", { name: "Cargo Hold" });
    const history = within(canvas.getByRole("group", { name: "Simulation History" }));
    await userEvent.click(hold);
    const list = await canvas.findByRole("list", { name: "Cargo Hold" });
    await expect(list).toBeVisible();
    await expect(
      within(list)
        .getAllByRole("spinbutton")
        .map((count) => [count.getAttribute("aria-label"), (count as HTMLInputElement).valueAsNumber]),
    ).toEqual([
      ["Number of EMP S", 200],
      ["Number of Hobgoblin II", 2],
      ["Number of Nanite Repair Paste", 30],
    ]);

    await userEvent.click(canvas.getByRole("button", { name: "Remove Hobgoblin II" }));
    await expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    await expect(canvas.getByRole("button", { name: "Remove Nanite Repair Paste" })).toHaveFocus();
    await expect(history.getByRole("button", { current: true })).toHaveAccessibleName("2 of 2");

    const emp = canvas.getByRole("spinbutton", { name: "Number of EMP S" });
    await userEvent.tripleClick(emp);
    await userEvent.keyboard("50{Enter}");
    await userEvent.keyboard("{ArrowUp}");
    await expect(emp).toHaveValue(51);
    await expect(history.getByRole("button", { current: true })).toHaveAccessibleName("4 of 4");

    await userEvent.tripleClick(emp);
    await userEvent.keyboard("0{Enter}");
    await userEvent.tripleClick(emp);
    await userEvent.keyboard("70{Escape}");
    await expect(emp).toHaveValue(51);
    await userEvent.tripleClick(emp);
    await userEvent.keyboard("60");
    await userEvent.tab();
    await expect(emp).toHaveValue(60);
    await userEvent.click(emp);
    await userEvent.click(canvas.getByRole("button", { name: "One fewer EMP S" }));
    await expect(emp).toHaveValue(59);
    await expect(history.getByRole("button", { current: true })).toHaveAccessibleName("6 of 6");

    await userEvent.click(canvas.getByRole("button", { name: "Remove All" }));
    await expect(canvas.queryByRole("list", { name: "Cargo Hold" })).toBeNull();
    await expect(hold).toHaveFocus();
    await expect(hold).toHaveTextContent("0.0/140.0m3");
    await expect(history.getByRole("button", { current: true })).toHaveAccessibleName("7 of 7");

    await userEvent.click(hold);
    await expect(await canvas.findByText("No Cargo Items Simulated")).toBeVisible();
  },
};

/** A double click, a drop on the wheel or Fit to Ship moves an item out of the cargo onto the ship; a charge loads and stays. */
export const FitFromCargo: Story = {
  parameters: {
    fit: {
      ...rifter,
      items: [
        ...rifter.items,
        { type_id: types["Gyrostabilizer II"], slot: { type: "cargo" }, quantity: 3, state: "offline" },
        { type_id: types["Small Shield Extender II"], slot: { type: "cargo" }, quantity: 1, state: "offline" },
        { type_id: types["EMP S"], slot: { type: "cargo" }, quantity: 100, state: "offline" },
        { type_id: types["Hobgoblin II"], slot: { type: "cargo" }, quantity: 1, state: "offline" },
      ],
    },
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const region = canvas.getByRole("region", { name: "Fitting" });
    const wheel = within(region);
    const hold = canvas.getByRole("button", { name: "Cargo Hold" });
    const history = within(canvas.getByRole("group", { name: "Simulation History" }));
    const step = () => history.getByRole("button", { current: true });
    const count = (name: string) => canvas.getByRole("spinbutton", { name: `Number of ${name}` });
    const row = (name: string) => within(canvas.getByRole("list", { name: "Cargo Hold" })).getByText(name);
    await userEvent.click(hold);
    await canvas.findByRole("list", { name: "Cargo Hold" });

    await refuses(row("Gyrostabilizer II"), hold);
    await dragAndDrop(row("Gyrostabilizer II"), canvasElement.querySelector("[data-centre]")!);
    await expect(wheel.getAllByRole("button", { name: /^Gyrostabilizer II/ })).toHaveLength(2);
    await expect(count("Gyrostabilizer II")).toHaveValue(2);
    await expect(step()).toHaveAccessibleName("2 of 2");

    await userEvent.dblClick(row("Gyrostabilizer II"));
    await expect(wheel.getAllByRole("button", { name: /^Gyrostabilizer II/ })).toHaveLength(3);
    await expect(count("Gyrostabilizer II")).toHaveValue(1);
    await expect(step()).toHaveAccessibleName("3 of 3");

    await userEvent.dblClick(row("Gyrostabilizer II"));
    await expect(wheel.getByText("No free slot for this module type")).toBeInTheDocument();
    await expect(count("Gyrostabilizer II")).toHaveValue(1);
    await expect(step()).toHaveAccessibleName("3 of 3");

    await userEvent.dblClick(row("Small Shield Extender II"));
    await expect(wheel.getAllByRole("button", { name: /^Small Shield Extender II/ })).toHaveLength(2);
    await expect(canvas.queryByRole("spinbutton", { name: "Number of Small Shield Extender II" })).toBeNull();
    await expect(step()).toHaveAccessibleName("4 of 4");

    const loaded = () => region.querySelectorAll("[data-state]:has([data-loaded])");
    await expect(loaded()).toHaveLength(1);
    await fireEvent.contextMenu(row("EMP S"));
    await userEvent.click(canvas.getByRole("menuitem", { name: "Fit to Ship" }));
    await expect(loaded()).toHaveLength(2);
    await expect(count("EMP S")).toHaveValue(100);

    await userEvent.dblClick(row("Hobgoblin II"));
    await expect(wheel.getByText("Hull cannot fit this drone type")).toBeInTheDocument();
    await expect(count("Hobgoblin II")).toHaveValue(1);
    await expect(step()).toHaveAccessibleName("5 of 5");
  },
};

/** Dragging what is in a bay to another bay or a fighter tube moves it there; with the copy key held, it copies. */
export const MoveBetweenBays: Story = {
  parameters: {
    fit: {
      ship: { type_id: types.Tristan },
      items: [
        { type_id: types["Hobgoblin II"], slot: { type: "drone_bay" }, quantity: 3, state: "active" },
        { type_id: types["Warrior II"], slot: { type: "cargo" }, quantity: 2, state: "offline" },
      ],
    },
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const hold = canvas.getByRole("button", { name: "Cargo Hold" });
    const droneBay = canvas.getByRole("button", { name: "Drone Bay" });
    const count = (name: string) => canvas.getByRole("spinbutton", { name: `Number of ${name}` });
    const row = (list: string, name: string) =>
      within(canvas.getByRole("list", { name: list }))
        .getByRole("spinbutton", { name: `Number of ${name}` })
        .closest("li")!
        .querySelectorAll("[draggable=true]")[1]!;

    await userEvent.click(droneBay);
    await canvas.findByRole("list", { name: "Drone Bay" });
    await refuses(row("Drone Bay", "Hobgoblin II"), droneBay);
    await refuses(row("Drone Bay", "Hobgoblin II"), canvasElement.querySelector("[data-centre]")!);
    await dragAndDrop(row("Drone Bay", "Hobgoblin II"), canvasElement.querySelector("[data-centre]")!, { copy: true });
    await expect(count("Hobgoblin II")).toHaveValue(4);
    await dragAndDrop(row("Drone Bay", "Hobgoblin II"), hold);
    await expect(count("Hobgoblin II")).toHaveValue(3);
    await dragAndDrop(row("Drone Bay", "Hobgoblin II"), hold);
    await expect(count("Hobgoblin II")).toHaveValue(2);

    await userEvent.click(hold);
    await canvas.findByRole("list", { name: "Cargo Hold" });
    await expect(count("Hobgoblin II")).toHaveValue(2);
    await dragAndDrop(row("Cargo Hold", "Warrior II"), droneBay, { copy: true });
    await expect(count("Warrior II")).toHaveValue(2);
    await dragAndDrop(row("Cargo Hold", "Warrior II"), droneBay);
    await expect(count("Warrior II")).toHaveValue(1);

    await userEvent.click(droneBay);
    await canvas.findByRole("list", { name: "Drone Bay" });
    await expect(count("Warrior II")).toHaveValue(2);
  },
};

/** Dragging a squadron out of the fighter bay onto a tube launches it from there. */
export const LaunchFromFighterBay: Story = {
  args: { statistics: <ShipStatistics /> },
  parameters: {
    fit: {
      ...nyx,
      items: nyx.items.map((item) => (item.type_id === types["Gungnir II"] ? { ...item, quantity: 12 } : item)),
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Manage" }));
    const tubes = await canvas.findByRole("group", { name: "Fighter Tubes" });
    const count = () => canvas.getByRole("spinbutton", { name: "Number of Gungnir II" });
    await expect(count()).toHaveValue(12);

    const gungnir = count().closest("li")!.querySelectorAll("[draggable=true]")[1]!;
    await dragAndDrop(gungnir, tubes.children[1]!);
    await expect(tubes.children[1]).toHaveAttribute("data-state", "launched");
    const launched = Number(
      within(tubes.children[1] as HTMLElement)
        .getByRole("meter")
        .getAttribute("aria-valuenow"),
    );
    await expect(launched).toBeGreaterThan(1);
    await expect(count()).toHaveValue(12 - launched);
  },
};

/** Move to Cargo, or a drop on the cargo hold, unfits into the cargo, a rig too; the copy key keeps it fitted. */
export const MoveToCargo: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    const wheel = within(canvas.getByRole("region", { name: "Fitting" }));
    const hold = canvas.getByRole("button", { name: "Cargo Hold" });
    const cannons = () => wheel.getAllByRole("button", { name: /^200mm AutoCannon II/ });

    await fireEvent.contextMenu(wheel.getByRole("button", { name: /^Damage Control II/ }));
    await userEvent.click(canvas.getByRole("menuitem", { name: "Move to Cargo" }));
    await expect(wheel.queryByRole("button", { name: /^Damage Control II/ })).toBeNull();

    await dragAndDrop(wheel.getByRole("button", { name: /^Small Projectile Burst Aerator I/ }), hold);
    await expect(wheel.queryByRole("button", { name: /^Small Projectile Burst Aerator I/ })).toBeNull();

    await dragAndDrop(cannons()[0]!, hold, { copy: true });
    await expect(cannons()).toHaveLength(2);
    await dragAndDrop(cannons()[0]!, hold);
    await expect(cannons()).toHaveLength(1);

    await userEvent.click(hold);
    await canvas.findByRole("list", { name: "Cargo Hold" });
    await expect(canvas.getByRole("spinbutton", { name: "Number of Damage Control II" })).toHaveValue(1);
    await expect(canvas.getByRole("spinbutton", { name: "Number of 200mm AutoCannon II" })).toHaveValue(2);
    await expect(canvas.getByRole("spinbutton", { name: "Number of Small Projectile Burst Aerator I" })).toHaveValue(1);
  },
};

/** A mutated module moved to the cargo has a row of its own, and goes back fitted by a drag or a double click, roll and all. */
export const FitMutatedFromCargo: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    const wheel = within(canvas.getByRole("region", { name: "Fitting" }));
    const mutated = () => wheel.queryByRole("button", { name: /^Abyssal Damage Control/ });
    const moveToCargo = async () => {
      await fireEvent.contextMenu(mutated()!);
      await userEvent.click(canvas.getByRole("menuitem", { name: "Move to Cargo" }));
      await expect(mutated()).toBeNull();
    };

    await fireEvent.contextMenu(wheel.getByRole("button", { name: /^Damage Control II/ }));
    await userEvent.click(canvas.getByRole("menuitem", { name: "Mutate" }));
    const window = await canvas.findByRole("region", { name: "Mutate Damage Control II" });
    await userEvent.click(within(window).getByRole("button", { name: "Close" }));
    await moveToCargo();

    await userEvent.click(canvas.getByRole("button", { name: "Cargo Hold" }));
    const list = within(await canvas.findByRole("list", { name: "Cargo Hold" }));
    // The slot takes a drop on all of it, not only on its button.
    const slot = wheel.getAllByRole("button", { name: "Empty Low Slot" })[0]!.closest("[data-state]")!;
    await dragAndDrop(list.getByText("Mutated Damage Control II"), slot);
    await expect(mutated()).toBeInTheDocument();
    await expect(list.queryByText("Mutated Damage Control II")).toBeNull();

    await moveToCargo();
    await userEvent.dblClick(list.getByText("Mutated Damage Control II"));
    await expect(mutated()).toBeInTheDocument();
    await expect(list.queryByText("Mutated Damage Control II")).toBeNull();
  },
};

/** One of a stack in the cargo mutates on its own, and turned back goes onto the stack again. */
export const MutateInCargo: Story = {
  parameters: {
    fit: {
      ...rifter,
      items: [
        ...rifter.items,
        { type_id: types["Damage Control II"], slot: { type: "cargo" }, quantity: 2, state: "offline" },
      ],
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Cargo Hold" }));
    const list = within(await canvas.findByRole("list", { name: "Cargo Hold" }));
    const row = (name: string) => list.getByText(name).closest("li")!;
    const count = (name: string) => canvas.getByRole("spinbutton", { name: `Number of ${name}` });

    await fireEvent.contextMenu(row("Damage Control II"));
    await userEvent.click(canvas.getByRole("menuitem", { name: "Mutate" }));
    const window = await canvas.findByRole("region", { name: "Mutate Damage Control II" });
    await expect(within(window).getByText("In Cargo")).toBeVisible();
    await expect(count("Damage Control II")).toHaveValue(1);
    await expect(count("Mutated Damage Control II")).toHaveValue(1);
    await userEvent.click(within(window).getByRole("button", { name: "More Rolls" }));
    await userEvent.click(within(window).getByRole("menuitem", { name: "Best Roll" }));
    await userEvent.click(within(window).getByRole("button", { name: "Close" }));

    await fireEvent.contextMenu(row("Mutated Damage Control II"));
    await userEvent.click(canvas.getByRole("menuitem", { name: "Edit Mutation" }));
    await expect(await canvas.findByRole("region", { name: "Mutate Damage Control II" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Close" }));

    await fireEvent.contextMenu(row("Mutated Damage Control II"));
    await userEvent.click(canvas.getByRole("menuitem", { name: "Remove Mutation" }));
    await expect(list.queryByText("Mutated Damage Control II")).toBeNull();
    await expect(count("Damage Control II")).toHaveValue(2);
  },
};

/** A squadron goes back into the fighter bay by its menu, or by a drop on the bay. */
export const UnloadToFighterBay: Story = {
  args: { statistics: <ShipStatistics /> },
  parameters: { fit: nyx },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Manage" }));
    const tubes = await canvas.findByRole("group", { name: "Fighter Tubes" });
    const states = () => [...tubes.children].map((tube) => tube.getAttribute("data-state"));
    await expect(states()).toEqual(["launched", "open", "launched", "open", "open"]);

    await fireEvent.contextMenu(tubes.children[0]!);
    await userEvent.click(canvas.getByRole("menuitem", { name: "Unload to Fighter Bay" }));
    await expect(states()).toEqual(["open", "open", "launched", "open", "open"]);
    await expect(canvas.getByRole("spinbutton", { name: "Number of Antaeus II" })).toBeInTheDocument();

    await dragAndDrop(tubes.children[2]!, canvas.getByRole("button", { name: "Fighter Bay" }));
    await expect(states()).toEqual(["open", "open", "open", "open", "open"]);
    await expect(canvas.getByRole("spinbutton", { name: "Number of Cyclops II" })).toHaveValue(3);
  },
};

/** The open fighter bay takes a drop on its list too; one in the middle of the wheel unloads a squadron, not loses it. */
export const DropOnOpenFighterBay: Story = {
  args: { statistics: <ShipStatistics /> },
  parameters: { fit: nyx },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Manage" }));
    const tubes = await canvas.findByRole("group", { name: "Fighter Tubes" });
    const states = () => [...tubes.children].map((tube) => tube.getAttribute("data-state"));
    const list = () => canvas.getByRole("list", { name: "Fighter Bay" });
    await expect(states()).toEqual(["launched", "open", "launched", "open", "open"]);

    await refuses(tubes.children[0]!, tubes.children[0]!);
    await dragAndDrop(tubes.children[0]!, list());
    await expect(states()).toEqual(["open", "open", "launched", "open", "open"]);
    await expect(canvas.getByRole("spinbutton", { name: "Number of Antaeus II" })).toBeInTheDocument();

    await dragAndDrop(tubes.children[2]!, canvasElement.querySelector("[data-centre]")!);
    await expect(states()).toEqual(["open", "open", "open", "open", "open"]);
    await expect(canvas.getByRole("spinbutton", { name: "Number of Cyclops II" })).toHaveValue(3);
  },
};

/** A cargo row previews its fit on hover, or why it cannot fit, and fits by Enter. */
export const CargoRowPreviewAndKeyboard: Story = {
  parameters: {
    fit: {
      ...rifter,
      items: [
        ...rifter.items,
        { type_id: types["Gyrostabilizer II"], slot: { type: "cargo" }, quantity: 1, state: "offline" },
        { type_id: types["Hobgoblin II"], slot: { type: "cargo" }, quantity: 1, state: "offline" },
      ],
    },
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const wheel = within(canvas.getByRole("region", { name: "Fitting" }));
    const previews = () => canvasElement.querySelectorAll("[data-preview]");
    await userEvent.click(canvas.getByRole("button", { name: "Cargo Hold" }));
    const list = within(await canvas.findByRole("list", { name: "Cargo Hold" }));

    const gyrostabilizer = list.getByRole("button", { name: "Gyrostabilizer II" });
    await userEvent.hover(gyrostabilizer);
    await waitFor(() => expect(previews()).toHaveLength(1));
    await userEvent.unhover(gyrostabilizer);
    await waitFor(() => expect(previews()).toHaveLength(0));

    const hobgoblin = list.getByRole("button", { name: "Hobgoblin II" });
    await userEvent.hover(hobgoblin);
    await expect(wheel.getByText("Hull cannot fit this drone type")).toBeInTheDocument();
    await userEvent.unhover(hobgoblin);
    await expect(wheel.queryByText("Hull cannot fit this drone type")).toBeNull();

    gyrostabilizer.focus();
    await userEvent.keyboard("{Enter}");
    await expect(wheel.getAllByRole("button", { name: /^Gyrostabilizer II/ })).toHaveLength(2);
    await expect(list.queryByRole("button", { name: "Gyrostabilizer II" })).toBeNull();
  },
};

/** Drones mutate per row of the bay; the window changes the drones selected in it. */
export const MutateDrones: Story = {
  parameters: {
    fit: {
      ship: { type_id: types.Tristan },
      items: [{ type_id: types["Hobgoblin II"], slot: { type: "drone_bay" }, quantity: 3, state: "active" }],
    },
  },
  play: async ({ canvas, userEvent }) => {
    const bay = canvas.getByRole("button", { name: "Drone Bay" });
    await userEvent.click(bay);
    const row = () => canvas.getByRole("listitem");
    await fireEvent.contextMenu(row());
    await userEvent.click(canvas.getByRole("menuitem", { name: "Mutate" }));
    const window = await canvas.findByRole("region", { name: "Mutate Hobgoblin II" });
    await expect(window).toBeVisible();
    await expect(within(window).getByText("Fitted · Drone Bay")).toBeVisible();

    const chip = (index: number) => within(window).getByRole("button", { name: new RegExp(`^Drone ${index}`) });
    await expect(chip(1)).toHaveAttribute("aria-pressed", "true");
    await expect(chip(3)).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(chip(2));
    await expect(chip(1)).toHaveAttribute("aria-pressed", "false");
    await expect(chip(2)).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(within(window).getByRole("button", { name: "Roll" }));
    await waitFor(() => expect(chip(2)).not.toHaveTextContent(/^Drone 2\s*0%$/));
    await expect(chip(1)).toHaveTextContent(/^Drone 1\s*0%$/);

    await userEvent.keyboard("{Control>}");
    await userEvent.click(chip(1));
    await userEvent.keyboard("{/Control}");
    await expect(chip(1)).toHaveAttribute("aria-pressed", "true");
    await expect(chip(3)).toHaveAttribute("aria-pressed", "false");

    const setAll = () => canvas.getByRole("menuitem", { name: "Set All Drones to Selected" });
    await userEvent.click(within(window).getByRole("button", { name: "More Rolls" }));
    await expect(setAll()).toBeDisabled();
    await userEvent.keyboard("{Escape}");

    await userEvent.click(chip(2));
    await userEvent.click(within(window).getByRole("button", { name: "More Rolls" }));
    await userEvent.click(setAll());
    await waitFor(() => expect(chip(3)).not.toHaveTextContent(/^Drone 3\s*0%$/));
    await expect(chip(1).textContent.slice("Drone 1".length)).toBe(chip(3).textContent.slice("Drone 3".length));

    await userEvent.click(chip(1));
    await userEvent.click(chip(1));
    await expect(chip(3)).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(within(window).getByRole("button", { name: "More Rolls" }));
    await userEvent.click(within(window).getByRole("menuitem", { name: "Best Roll" }));
    await userEvent.click(within(window).getByRole("button", { name: "Close" }));

    await expect(row()).toHaveTextContent("Mutated Hobgoblin II");
    await fireEvent.contextMenu(row());
    await userEvent.click(canvas.getByRole("menuitem", { name: "Remove Mutation" }));
    await waitFor(() => expect(row()).not.toHaveTextContent("Mutated"));
  },
};

export const DroneTooltip: Story = {
  parameters: {
    fit: {
      ship: { type_id: types.Tristan },
      items: [{ type_id: types["Hobgoblin II"], slot: { type: "drone_bay" }, quantity: 2, state: "active" }],
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Drone Bay" }));
    const range = canvas.getByText("Optimal range within 2,625 m");
    await userEvent.hover(canvas.getByRole("group", { name: "Active Hobgoblin II" }));
    await expect(range).not.toBeVisible();
    await userEvent.hover(canvas.getByRole("listitem").querySelector<HTMLElement>("[draggable=true]")!);
    await expect(range).toBeVisible();
  },
};

/** Clicking the drone bay lists its drones, with boxes for how many are active; each change is one step. */
export const DroneBay: Story = {
  parameters: {
    fit: {
      ship: { type_id: types.Tristan },
      items: [
        { type_id: types["Warrior II"], slot: { type: "drone_bay" }, quantity: 2, state: "active" },
        { type_id: types["Hobgoblin II"], slot: { type: "drone_bay" }, quantity: 1, state: "active" },
        { type_id: types["Hobgoblin II"], slot: { type: "drone_bay" }, quantity: 2, state: "offline" },
        { type_id: types["Hammerhead II"], slot: { type: "drone_bay" }, quantity: 3, state: "offline" },
      ],
    },
  },
  play: async ({ canvas, userEvent }) => {
    const bay = canvas.getByRole("button", { name: "Drone Bay" });
    const history = within(canvas.getByRole("group", { name: "Simulation History" }));
    const step = () => history.getByRole("button", { current: true });
    const header = () => canvas.getByText(/^Active drones:/);
    await userEvent.click(bay);
    const list = await canvas.findByRole("list", { name: "Drone Bay" });
    await expect(list).toBeVisible();
    await expect(header()).toHaveTextContent("Active drones: 3 / 5");
    await expect(canvas.getByRole("spinbutton", { name: "Number of Hobgoblin II" })).toHaveValue(3);
    await expect(canvas.getByRole("spinbutton", { name: "Number of Warrior II" })).toHaveValue(2);

    const hobgoblins = within(canvas.getByRole("group", { name: "Active Hobgoblin II" }));
    const boxes = () => hobgoblins.getAllByRole("button").map((box) => box.dataset.state);
    await expect(boxes()).toEqual(["active", "open", "open", "none", "none"]);
    await expect(hobgoblins.getByRole("button", { pressed: true })).toHaveAccessibleName("1 active");
    const hammerheads = within(canvas.getByRole("group", { name: "Active Hammerhead II" }));
    await expect(hammerheads.getAllByRole("button").map((box) => box.dataset.state)).toEqual([
      "open",
      "over",
      "over",
      "none",
      "none",
    ]);
    await expect(hammerheads.getByRole("button", { name: "1 active" })).toBeEnabled();
    await expect(hammerheads.getByRole("button", { name: "2 active" })).toBeDisabled();

    await userEvent.click(hobgoblins.getByRole("button", { name: "3 active" }));
    await expect(boxes()).toEqual(["active", "active", "active", "none", "none"]);
    await expect(hobgoblins.getByRole("button", { pressed: true })).toHaveAccessibleName("3 active");
    await expect(header()).toHaveTextContent("Active drones: 5 / 5");
    await expect(step()).toHaveAccessibleName("2 of 2");

    await userEvent.click(hobgoblins.getByRole("button", { name: "3 active" }));
    await expect(boxes()).toEqual(["active", "active", "open", "none", "none"]);
    await expect(step()).toHaveAccessibleName("3 of 3");

    await userEvent.click(canvas.getByRole("button", { name: "Remove Warrior II" }));
    await expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    await expect(canvas.getByRole("button", { name: "Remove Hobgoblin II" })).toHaveFocus();
    await expect(header()).toHaveTextContent("Active drones: 2 / 5");
    await expect(step()).toHaveAccessibleName("4 of 4");

    const count = canvas.getByRole("spinbutton", { name: "Number of Hobgoblin II" });
    await userEvent.tripleClick(count);
    await userEvent.keyboard("6{Enter}");
    await expect(count).toHaveValue(6);
    await expect(header()).toHaveTextContent("Active drones: 5 / 5");
    await userEvent.keyboard("{ArrowDown}");
    await expect(count).toHaveValue(5);
    await expect(step()).toHaveAccessibleName("6 of 6");

    await userEvent.click(canvas.getByRole("button", { name: "Remove All" }));
    await userEvent.click(bay);
    await expect(await canvas.findByText("No Drones Simulated")).toBeVisible();
  },
};

/** Service modules go in a row below the wheel; the ammo hold has no limit, and fighters go in the fighter bay. */
export const Keepstar: Story = {
  args: { statistics: <ShipStatistics /> },
  parameters: { fit: keepstar },
  play: async ({ canvas, userEvent }) => {
    const services = canvas.getAllByRole("button", { name: /^Standup (Market Hub|Cloning Center) I/ });
    await expect(services.map((service) => service.getAttribute("aria-label"))).toEqual([
      "Standup Market Hub I, online",
      "Standup Cloning Center I, offline",
    ]);
    await expect(canvas.getByRole("group", { name: "Structure Services" }).children).toHaveLength(8);
    await expect(canvas.getByRole("button", { name: "Ammo Hold" })).toHaveTextContent("8.0/0.0m3");
    await expect(canvas.getByRole("button", { name: "Ammo Hold" })).not.toHaveAttribute("data-over");
    await expect(canvas.getByRole("button", { name: "Fighter Bay" })).toHaveTextContent("18,000.0/400,000.0m3");
    await expect(canvas.queryByRole("button", { name: "Cargo Hold" })).toBeNull();
    await expect(canvas.queryByRole("img", { name: /^Fitting/ })).toBeNull();
    const history = canvas.getByRole("group", { name: "Simulation History" }).getBoundingClientRect();
    const rack = canvas.getByRole("group", { name: "Structure Services" }).getBoundingClientRect();
    await expect(history.top).toBeGreaterThanOrEqual(rack.bottom);
    const wheel = canvas.getByRole("region", { name: "Fitting" }).getBoundingClientRect();
    await expect(rack.left + rack.width / 2).toBeCloseTo(wheel.left + wheel.width / 2, 0);
    await expect(canvas.getByRole("region", { name: "Fitting Window" }).getBoundingClientRect().height).toBe(694);

    await userEvent.hover(services[1]!);
    await expect(canvas.getByText("Offline Passive Module")).toBeVisible();
    await userEvent.click(services[1]!);
    await expect(canvas.getByRole("button", { name: "Standup Cloning Center I, online" })).toBeInTheDocument();
    const actions = within(canvas.getByRole("group", { name: "Standup Market Hub I" }));
    services[0]!.focus();
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();
    await expect(actions.getByRole("button", { name: "Put Offline" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    canvas.getByRole("button", { name: "Standup Market Hub I, offline" }).focus();
    await userEvent.tab();
    await expect(actions.getByRole("button", { name: "Unfit Module" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.queryByRole("button", { name: /^Standup Market Hub I/ })).toBeNull();

    const steps = within(canvas.getByRole("group", { name: "Simulation History" }));
    await expect(steps.getByRole("button", { current: true })).toHaveAccessibleName("4 of 4");
  },
};

/** Dragging a service module to a service slot fits it there, and moves a fitted one. */
export const DragServiceModule: Story = {
  args: { browser: <ItemBrowser /> },
  parameters: { fit: { ship: { type_id: types.Keepstar }, items: [] } },
  play: async ({ canvas, userEvent }) => {
    const slots = () => canvas.getByRole("group", { name: "Structure Services" }).children;
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "standup market hub i");

    await dragAndDrop(await canvas.findByRole("button", { name: "Standup Market Hub I" }), slots()[3]!);
    await expect(slots()[3]!).toHaveAttribute("data-state", "online");

    await dragAndDrop(canvas.getByRole("button", { name: "Standup Market Hub I, online" }), slots()[5]!);
    await expect(slots()[3]!).toHaveAttribute("data-state", "empty");
    await expect(slots()[5]!).toHaveAttribute("data-state", "online");
  },
};

/** The squadrons in the fighter tubes, full or not. */
export const FighterSquadrons: Story = {
  args: { statistics: <ShipStatistics /> },
  parameters: {
    fit: {
      ship: { type_id: types.Keepstar },
      items: [
        { type_id: types["Standup Templar I"], slot: { type: "fighter_tube", index: 0 }, quantity: 9, state: "online" },
        { type_id: types["Standup Templar I"], slot: { type: "fighter_tube", index: 1 }, quantity: 4, state: "online" },
      ],
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Fighters" })).toHaveTextContent(
      "1 Full Squadrons1 Partial Squadrons",
    );
  },
};

/** A carrier has a fighter bay for a drone bay: its tubes above what is in it; each change is one step. */
export const FighterBay: Story = {
  args: { statistics: <ShipStatistics /> },
  parameters: { fit: nyx },
  play: async ({ canvas, userEvent }) => {
    const bay = canvas.getByRole("button", { name: "Fighter Bay" });
    const step = () =>
      within(canvas.getByRole("group", { name: "Simulation History" })).getByRole("button", { current: true });
    await expect(canvas.queryByRole("button", { name: "Drone Bay" })).toBeNull();
    await expect(bay).toHaveTextContent("24,000.0/137,500.0m3");
    await expect(canvas.getByRole("region", { name: "Fighters" })).toHaveTextContent(
      "1 Full Squadrons1 Partial Squadrons",
    );

    await userEvent.click(canvas.getByRole("button", { name: "Manage" }));
    const tubes = await canvas.findByRole("group", { name: "Fighter Tubes" });
    await expect(tubes).toBeVisible();
    await expect(canvas.getByLabelText("Light Fighters: 0 of 3")).toBeInTheDocument();
    await expect(canvas.getByLabelText("Heavy Fighters: 2 of 4")).toBeInTheDocument();
    await expect(canvas.queryByLabelText(/^Support Fighters/)).toBeNull();
    await expect([...tubes.children].map((tube) => tube.getAttribute("data-state"))).toEqual([
      "launched",
      "open",
      "launched",
      "open",
      "open",
    ]);
    await expect(
      within(canvas.getByRole("list", { name: "Fighter Bay" }))
        .getAllByRole("spinbutton")
        .map((count) => [count.getAttribute("aria-label"), (count as HTMLInputElement).valueAsNumber]),
    ).toEqual([
      ["Number of Gungnir II", 6],
      ["Number of Templar II", 12],
    ]);

    await userEvent.click(canvas.getByRole("button", { name: "One more Cyclops II" }));
    await expect(within(tubes).getAllByRole("meter")[1]).toHaveAttribute("aria-valuetext", "4 of 6");
    await userEvent.click(canvas.getByRole("button", { name: "Remove Antaeus II" }));
    await expect(tubes.children[0]).toHaveAttribute("data-state", "open");
    await expect(canvas.getByLabelText("Heavy Fighters: 1 of 4")).toBeInTheDocument();
    await expect(step()).toHaveAccessibleName("3 of 3");

    await userEvent.click(canvas.getByRole("button", { name: "Remove All" }));
    await expect(step()).toHaveAccessibleName("4 of 4");
    await userEvent.click(bay);
    await expect(await canvas.findByText("No Fighters Simulated in Fighter Bay")).toBeVisible();
    await expect([...tubes.children].map((tube) => tube.getAttribute("data-state"))).toEqual([
      "open",
      "open",
      "open",
      "open",
      "open",
    ]);
    await expect(canvas.queryByRole("button", { name: "Remove All" })).toBeNull();
  },
};

/** Hovering a fighter shows it in the tube it would launch from; dropping it on a tube launches it there. */
export const LaunchFighters: Story = {
  args: { browser: <ItemBrowser /> },
  parameters: { fit: { ship: { type_id: types.Nyx }, items: [] } },
  play: async ({ canvas, userEvent }) => {
    const bay = canvas.getByRole("button", { name: "Fighter Bay" });
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "cyclops ii");
    const cyclops = await canvas.findByRole("button", { name: "Cyclops II" });

    await userEvent.click(bay);
    const tubes = await canvas.findByRole("group", { name: "Fighter Tubes" });
    await userEvent.hover(cyclops);
    await expect(tubes.children[0]).toHaveAttribute("data-preview");
    await userEvent.unhover(cyclops);
    await expect(tubes.children[0]).toHaveAttribute("data-state", "open");

    await dragAndDrop(cyclops, tubes.children[3]!);
    await expect(tubes.children[3]).toHaveAttribute("data-state", "launched");
    await dragAndDrop(canvas.getByRole("button", { name: "Cyclops II" }), bay);
    await userEvent.dblClick(canvas.getByRole("button", { name: "Cyclops II" }));
    await expect(tubes.children[0]).toHaveAttribute("data-state", "launched");
    await expect(tubes.closest("[popover]")).toBeVisible();
    await expect(await canvas.findByRole("spinbutton", { name: "Number of Cyclops II" })).toHaveValue(6);
  },
};

/** Clicking an empty tube shows the fighters the hull takes in the item browser, with the bay left open. */
export const BrowseFromEmptyTube: Story = {
  args: { browser: <ItemBrowser /> },
  parameters: { fit: nyx },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const pressed = () =>
      within(canvas.getByRole("group", { name: "Filters" }))
        .getAllByRole("button", { pressed: true })
        .map((button) => button.getAttribute("aria-label"));
    await userEvent.click(canvas.getByRole("button", { name: "Fighter Bay" }));
    await expect(canvas.queryByRole("button", { name: "Tube 1" })).toBeNull();
    await userEvent.click(await canvas.findByRole("button", { name: "Empty Tube 2" }));
    await expect(canvas.getByRole("tab", { name: "Modules" })).toHaveAttribute("aria-selected", "true");
    await expect(pressed()).toEqual(["Drones", "Hull Restrictions"]);
    await expect(canvasElement.querySelector("[data-fighters]")).toBeVisible();
  },
};

/** An open bay stays open while the item browser adds to it; a click elsewhere, Escape or another bay closes it. */
export const BayStaysOpenForBrowser: Story = {
  args: { browser: <ItemBrowser /> },
  parameters: { fit: nyx },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const bay = canvas.getByRole("button", { name: "Fighter Bay" });
    const panel = () => canvasElement.querySelector("[data-fighters]")!;
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "cyclops ii");
    const cyclops = await canvas.findByRole("button", { name: "Cyclops II" });

    await userEvent.click(bay);
    await expect(panel()).toBeVisible();
    await userEvent.click(cyclops);
    await expect(panel()).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect(panel()).not.toBeVisible();

    await userEvent.click(bay);
    await userEvent.click(canvas.getByRole("group", { name: "Simulation History" }));
    await expect(panel()).not.toBeVisible();

    await userEvent.click(bay);
    await userEvent.click(bay);
    await expect(panel()).not.toBeVisible();

    await userEvent.click(bay);
    await userEvent.click(canvas.getByRole("button", { name: "Cargo Hold" }));
    await expect(panel()).not.toBeVisible();
    await expect(canvas.getByText("No Cargo Items Simulated")).toBeVisible();
  },
};
