import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, spyOn, waitFor, within } from "storybook/test";

import { ItemBrowser } from "../ItemBrowser/ItemBrowser";
import { dragAndDrop, refuses } from "./dragAndDrop";
import { FittingWindow } from "./FittingWindow";
import { rifter, keepstar } from "./storyFits";

const meta = {
  component: FittingWindow,
} satisfies Meta<typeof FittingWindow>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Dragging a hull to the middle of the wheel simulates it; a slot refuses it. */
export const DragHull: Story = {
  args: { browser: <ItemBrowser /> },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "slasher");
    await userEvent.click(canvas.getByRole("button", { name: "Frigate" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Minmatar/ }));
    const slasher = canvas.getByRole("button", { name: "Slasher" });
    await expect(slasher).toHaveAttribute("draggable", "true");

    const wheel = canvas.getByRole("region", { name: "Fitting" });
    await refuses(slasher, wheel.querySelector("[data-state]")!);
    await dragAndDrop(slasher, canvasElement.querySelector("[data-centre]")!);

    const history = within(canvas.getByRole("group", { name: "Simulation History" }));
    await expect(history.getByRole("button", { current: true })).toHaveAccessibleName("2 of 2");
    await expect(canvas.getAllByText("Slasher")).toHaveLength(2);
  },
};

/** Hovering a module shows it in the wheel; a double click fits it. */
export const FitModule: Story = {
  args: { browser: <ItemBrowser /> },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const wheel = canvas.getByRole("region", { name: "Fitting" });
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "damage control ii");
    const row = canvas.getByRole("button", { name: "Damage Control II" });

    await userEvent.hover(row);
    await waitFor(() => expect(wheel.querySelectorAll("[data-preview]")).toHaveLength(1));
    await expect(within(wheel).queryByRole("button", { name: /^Damage Control II/ })).toBeNull();

    await userEvent.unhover(row);
    await waitFor(() => expect(wheel.querySelectorAll("[data-preview]")).toHaveLength(0));

    await userEvent.dblClick(row);
    await expect(within(wheel).getByRole("button", { name: /^Damage Control II,/ })).toBeInTheDocument();
    await expect(canvasElement.querySelectorAll("[data-preview]")).toHaveLength(0);
    const history = within(canvas.getByRole("group", { name: "Simulation History" }));
    await expect(history.getByRole("button", { current: true })).toHaveAccessibleName("2 of 2");
  },
};

/** Clicking an empty slot opens the item browser on the modules for that slot and hull. */
export const BrowseEmptySlot: Story = {
  args: { browser: <ItemBrowser /> },
  play: async ({ canvas, userEvent }) => {
    const pressed = () =>
      within(canvas.getByRole("group", { name: "Filters" }))
        .getAllByRole("button", { pressed: true })
        .map((button) => button.getAttribute("aria-label"));

    await userEvent.click(canvas.getAllByRole("button", { name: "Empty Low Slot" })[0]!);
    await expect(canvas.getByRole("tab", { name: "Modules" })).toHaveAttribute("aria-selected", "true");
    await expect(pressed()).toEqual(["Low Slot", "Hull Restrictions"]);

    await userEvent.click(canvas.getByRole("button", { name: "Hull Restrictions" }));
    await userEvent.click(canvas.getByRole("tab", { name: "Charges" }));
    await userEvent.click(canvas.getByRole("button", { name: "Item Browser" }));
    await userEvent.click(canvas.getAllByRole("button", { name: "Empty Rig Slot" })[0]!);
    await expect(canvas.getByRole("button", { name: "Item Browser" })).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByRole("tab", { name: "Modules" })).toHaveAttribute("aria-selected", "true");
    await expect(pressed()).toEqual(["Rig & Subsystem Slots", "Hull Restrictions"]);
  },
};

/** Clicking an empty service slot opens the item browser on the service modules. */
export const BrowseEmptyServiceSlot: Story = {
  args: { browser: <ItemBrowser /> },
  parameters: { fit: keepstar },
  play: async ({ canvas, userEvent }) => {
    const pressed = () =>
      within(canvas.getByRole("group", { name: "Filters" }))
        .getAllByRole("button", { pressed: true })
        .map((button) => button.getAttribute("aria-label"));

    await userEvent.click(canvas.getAllByRole("button", { name: "Empty Service Slot" })[0]!);
    await expect(canvas.getByRole("tab", { name: "Modules" })).toHaveAttribute("aria-selected", "true");
    await expect(pressed()).toEqual(["Service Slot", "Hull Restrictions"]);
  },
};

/** Clicking an implant or booster slot opens the item browser on that slot. */
export const BrowseAugmentationSlot: Story = {
  args: { browser: <ItemBrowser /> },
  play: async ({ canvas, userEvent }) => {
    const pressed = () =>
      within(canvas.getByRole("group", { name: "Filters" }))
        .getAllByRole("button", { pressed: true })
        .map((button) => button.getAttribute("aria-label"));
    const implants = () => within(canvas.getByRole("list", { name: "Implants" }));

    await userEvent.click(canvas.getByRole("button", { name: "Empty Implant Slot 3" }));
    await expect(canvas.getByRole("tab", { name: "Implants" })).toHaveAttribute("aria-selected", "true");
    await expect(pressed()).toEqual(["Implants"]);
    await expect(canvas.getByRole("button", { name: "By Slot" })).toHaveAttribute("aria-pressed", "true");
    await expect(implants().getByRole("button", { name: "Implant Slot 3" })).toHaveAttribute("aria-expanded", "true");
    await expect(implants().getByRole("button", { name: "Implant Slot 1" })).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(canvas.getByRole("button", { name: "Empty Booster Slot" }));
    await expect(pressed()).toEqual(["Boosters"]);
    await expect(implants().queryByRole("button", { expanded: true })).toBeNull();
  },
};

/** Dragging a module to a slot fits it there; to the middle of the wheel, in the first free slot. */
export const DragModule: Story = {
  args: { browser: <ItemBrowser /> },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const wheel = canvas.getByRole("region", { name: "Fitting" });
    const lowSlots = () => Array.from(wheel.querySelectorAll("[data-state]")).slice(16, 20);
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "damage control ii");

    await dragAndDrop(canvas.getByRole("button", { name: "Damage Control II" }), lowSlots()[2]!);
    await expect(lowSlots()[2]!.querySelector("[role=button]")).toHaveAccessibleName(/^Damage Control II,/);

    await dragAndDrop(
      canvas.getByRole("button", { name: "Damage Control II" }),
      canvasElement.querySelector("[data-centre]")!,
    );
    await expect(lowSlots()[0]!.querySelector("[role=button]")).toHaveAccessibleName(/^Damage Control II,/);
  },
};

/** An implant goes only in its own numbered slot; a booster in the empty booster slot, whatever its number. */
export const DragImplantAndBooster: Story = {
  args: { browser: <ItemBrowser /> },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const slot = (name: string) => canvasElement.querySelector(`[data-slot=${name}]`)!;
    await userEvent.click(canvas.getByRole("tab", { name: "Implants" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "synth drop booster");
    await dragAndDrop(
      canvas.getByRole("button", { name: "Synth Drop Booster" }),
      canvasElement.querySelector("[data-kind=booster]")!,
    );
    await expect(canvas.getByRole("group", { name: "Synth Drop Booster" })).toBeInTheDocument();

    await userEvent.clear(canvas.getByRole("searchbox", { name: "Search" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "genolution core augmentation ca-1");
    const implant = canvas.getByRole("button", { name: "Genolution Core Augmentation CA-1" });
    const dataTransfer = new DataTransfer();
    await fireEvent.dragStart(implant, { dataTransfer });
    await waitFor(async () => expect(await fireEvent.dragOver(slot("implant-2"), { dataTransfer })).toBe(true));
    await fireEvent.dragEnd(implant, { dataTransfer });

    await dragAndDrop(implant, slot("implant-1"));
    await expect(slot("implant-1")).toHaveAttribute("data-filled");
  },
};

/** A module drags its own icon, and previews where it goes over the middle of the wheel. */
export const DragModulePreview: Story = {
  args: { browser: <ItemBrowser /> },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const wheel = canvas.getByRole("region", { name: "Fitting" });
    const previews = () => wheel.querySelectorAll("[data-preview]");
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "damage control ii");
    const row = canvas.getByRole("button", { name: "Damage Control II" });
    await userEvent.hover(row);
    await waitFor(() => expect(previews()).toHaveLength(1));

    const dataTransfer = new DataTransfer();
    const setDragImage = spyOn(dataTransfer, "setDragImage");
    await fireEvent.dragStart(row, { dataTransfer });
    await expect(setDragImage).toHaveBeenCalledWith(expect.any(HTMLElement), 32, 32);
    const image = setDragImage.mock.calls[0]![0] as HTMLElement;
    await expect(Array.from(image.querySelectorAll("img"), (layer) => layer.loading)).toEqual(["eager", "eager"]);
    await waitFor(() => expect(previews()).toHaveLength(0));

    const centre = canvasElement.querySelector("[data-centre]")!;
    await waitFor(async () => {
      await fireEvent.dragEnter(centre, { dataTransfer });
      await expect(previews()).toHaveLength(1);
    });
    await fireEvent.dragLeave(centre, { dataTransfer });
    await waitFor(() => expect(previews()).toHaveLength(0));
    await fireEvent.dragEnd(row, { dataTransfer });
  },
};

/** A bay or the middle of the wheel refuses what it would not take. */
export const DropRefused: Story = {
  args: { browser: <ItemBrowser /> },
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "hobgoblin ii");
    await refuses(
      canvas.getByRole("button", { name: "Hobgoblin II" }),
      canvas.getByRole("button", { name: "Drone Bay" }),
    );

    await userEvent.click(canvas.getByRole("tab", { name: "Charges" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "scourge heavy missile");
    await refuses(
      canvas.getByRole("button", { name: "Scourge Heavy Missile" }),
      canvasElement.querySelector("[data-centre]")!,
    );

    const damageControl = within(canvas.getByRole("region", { name: "Fitting" })).getByRole("button", {
      name: /^Damage Control II/,
    });
    await refuses(damageControl, canvas.getByRole("button", { name: "Cargo Hold" }));
  },
};

/** The fit refuses a module without a free slot, or a charge no fitted module loads, and the wheel says so. */
export const NoRoom: Story = {
  args: { browser: <ItemBrowser /> },
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const wheel = within(canvas.getByRole("region", { name: "Fitting" }));
    const previews = () => canvasElement.querySelectorAll("[data-preview]");
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "gyrostabilizer ii");
    const gyrostabilizer = canvas.getByRole("button", { name: "Gyrostabilizer II" });
    await userEvent.dblClick(gyrostabilizer);
    await userEvent.dblClick(gyrostabilizer);
    await userEvent.unhover(gyrostabilizer);

    await userEvent.hover(gyrostabilizer);
    await expect(wheel.getByText("No free slot for this module type")).toBeInTheDocument();
    await expect(previews()).toHaveLength(0);
    await userEvent.dblClick(gyrostabilizer);
    await expect(wheel.getAllByRole("button", { name: /^Gyrostabilizer II/ })).toHaveLength(3);
    await userEvent.unhover(gyrostabilizer);
    await expect(wheel.queryByText("No free slot for this module type")).toBeNull();

    const centre = canvasElement.querySelector("[data-centre]")!;
    const dataTransfer = new DataTransfer();
    await fireEvent.dragStart(gyrostabilizer, { dataTransfer });
    await expect(wheel.queryByText("No free slot for this module type")).toBeNull();
    await fireEvent.dragEnter(centre, { dataTransfer });
    await expect(wheel.getByText("No free slot for this module type")).toBeInTheDocument();
    await fireEvent.dragLeave(centre, { dataTransfer });
    await expect(wheel.queryByText("No free slot for this module type")).toBeNull();
    await fireEvent.dragEnd(gyrostabilizer, { dataTransfer });

    await userEvent.click(canvas.getByRole("tab", { name: "Charges" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "scourge heavy missile");
    const missile = canvas.getByRole("button", { name: "Scourge Heavy Missile" });
    await userEvent.hover(missile);
    await expect(wheel.getByText("No fitted module can load this charge")).toBeInTheDocument();
    await userEvent.unhover(missile);
    await expect(wheel.queryByText("No fitted module can load this charge")).toBeNull();
  },
};

/** The hull refuses a module it cannot fit, dragged, hovered or double clicked, and the wheel says so. */
export const HullCannotFit: Story = {
  args: { browser: <ItemBrowser /> },
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const wheel = within(canvas.getByRole("region", { name: "Fitting" }));
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "medium projectile burst aerator i");
    const aerator = canvas.getByRole("button", { name: "Medium Projectile Burst Aerator I" });
    const dataTransfer = new DataTransfer();
    await fireEvent.dragStart(aerator, { dataTransfer });
    await expect(await wheel.findByText("Hull cannot fit this module type")).toBeInTheDocument();
    await expect(
      await fireEvent.dragOver(wheel.getAllByRole("button", { name: "Empty Rig Slot" })[0]!, { dataTransfer }),
    ).toBe(true);
    await expect(await fireEvent.dragOver(canvasElement.querySelector("[data-centre]")!, { dataTransfer })).toBe(true);
    await fireEvent.dragEnd(aerator, { dataTransfer });
    await expect(wheel.queryByText("Hull cannot fit this module type")).toBeNull();

    const previews = () => canvasElement.querySelectorAll("[data-preview]");
    await userEvent.hover(aerator);
    await expect(wheel.getByText("Hull cannot fit this module type")).toBeInTheDocument();
    await expect(previews()).toHaveLength(0);
    await userEvent.dblClick(aerator);
    await expect(wheel.getAllByRole("button", { name: "Empty Rig Slot" })).toHaveLength(2);
    await expect(wheel.getByText("Hull cannot fit this module type")).toBeInTheDocument();
    await userEvent.unhover(aerator);
    await expect(wheel.queryByText("Hull cannot fit this module type")).toBeNull();

    aerator.focus();
    await userEvent.keyboard("{Enter}");
    await expect(wheel.getByText("Hull cannot fit this module type")).toBeInTheDocument();
    await waitFor(() => expect(wheel.queryByText("Hull cannot fit this module type")).toBeNull(), { timeout: 5000 });

    await userEvent.clear(canvas.getByRole("searchbox", { name: "Search" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "small projectile burst aerator i");
    const small = canvas.getByRole("button", { name: "Small Projectile Burst Aerator I" });
    await userEvent.hover(small);
    await waitFor(() => expect(previews()).toHaveLength(1));
    await userEvent.unhover(small);
    await fireEvent.dragStart(small, { dataTransfer });
    await expect(wheel.queryByText("Hull cannot fit this module type")).toBeNull();
    await fireEvent.dragEnd(small, { dataTransfer });

    for (const [name, text] of [
      ["Hobgoblin II", "Hull cannot fit this drone type"],
      ["Templar II", "Hull cannot fit this fighter type"],
    ] as const) {
      await userEvent.clear(canvas.getByRole("searchbox", { name: "Search" }));
      await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), name.toLowerCase());
      const leaf = canvas.getByRole("button", { name });
      await userEvent.hover(leaf);
      await expect(wheel.getByText(text)).toBeInTheDocument();
      await userEvent.unhover(leaf);
    }
  },
};

/** A double click loads a charge in every module that takes it; a drop, in that one module. */
export const LoadCharge: Story = {
  args: { browser: <ItemBrowser /> },
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    const wheel = canvas.getByRole("region", { name: "Fitting" });
    const loaded = () => wheel.querySelectorAll("[data-state]:has([data-loaded])");
    const slots = (name: RegExp) =>
      within(wheel)
        .getAllByRole("button", { name })
        .map((module) => module.closest("[data-state]")!);
    const icons = (name: RegExp) => slots(name).map((slot) => slot.querySelector("img")!.src);
    await userEvent.click(canvas.getByRole("tab", { name: "Charges" }));
    await userEvent.click(canvas.getByRole("button", { name: "Rocket Launcher II" }));
    await expect(loaded()).toHaveLength(1);

    await dragAndDrop(canvas.getByRole("button", { name: "Mjolnir Rocket" }), slots(/^Rocket Launcher II/)[0]!);
    await expect(loaded()).toHaveLength(2);

    await userEvent.click(canvas.getByRole("button", { name: "200mm AutoCannon II" }));
    const fusion = canvas.getByRole("button", { name: "Fusion S" });
    const dataTransfer = new DataTransfer();
    await fireEvent.dragStart(fusion, { dataTransfer });
    await expect(await fireEvent.dragOver(slots(/^Rocket Launcher II/)[0]!, { dataTransfer })).toBe(true);
    await fireEvent.dragEnd(fusion, { dataTransfer });

    const unloaded = slots(/^200mm AutoCannon II/).find((slot) => !slot.querySelector("[data-loaded]"))!;
    await dragAndDrop(fusion, unloaded);
    await expect(loaded()).toHaveLength(3);
    const [first, second] = icons(/^200mm AutoCannon II/);
    await expect(first).not.toBe(second);

    await userEvent.dblClick(fusion);
    await waitFor(() => expect(new Set(icons(/^200mm AutoCannon II/)).size).toBe(1));
  },
};
