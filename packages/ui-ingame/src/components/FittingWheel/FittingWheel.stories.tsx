import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, spyOn, waitFor, within } from "storybook/test";

import { FittingWheel } from "./FittingWheel";

const types = {
  Rifter: 587,
  Confessor: 34317,
  "200mm AutoCannon II": 2889,
  "EMP S": 185,
  "Rocket Launcher II": 10631,
  "1MN Afterburner II": 438,
  "Small Shield Extender II": 380,
  "Damage Control II": 2048,
  "Gyrostabilizer II": 519,
  "Small Projectile Burst Aerator I": 31668,
  "High-grade Snake Alpha": 19540,
  "High-grade Snake Beta": 19551,
  "Synth Exile Booster": 28676,
  "Synth Drop Booster": 28674,
  Astrahus: 35832,
  "Giant Secure Container": 11489,
  "Small Mobile Siphon Unit": 33477,
};

const rifter = {
  ship: { type_id: types.Rifter },
  items: [
    {
      type_id: types["200mm AutoCannon II"],
      slot: { type: "high", index: 0 },
      state: "active",
      charge: { type_id: types["EMP S"] },
    },
    { type_id: types["200mm AutoCannon II"], slot: { type: "high", index: 1 }, state: "overload" },
    { type_id: types["Rocket Launcher II"], slot: { type: "high", index: 2 }, state: "active" },
    { type_id: types["1MN Afterburner II"], slot: { type: "medium", index: 0 }, state: "active" },
    { type_id: types["Small Shield Extender II"], slot: { type: "medium", index: 1 }, state: "active" },
    { type_id: types["Damage Control II"], slot: { type: "low", index: 0 }, state: "active" },
    { type_id: types["Gyrostabilizer II"], slot: { type: "low", index: 1 }, state: "offline" },
    { type_id: types["Small Projectile Burst Aerator I"], slot: { type: "rig", index: 0 }, state: "active" },
  ],
};

const meta = {
  component: FittingWheel,
} satisfies Meta<typeof FittingWheel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EmptyRifter: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole("region", { name: "Fitting" })).toBeInTheDocument();
    // A Rifter has 3 high, 3 medium and 4 low slots of 8 each, and 3 rig slots.
    await expect(canvasElement.querySelectorAll('[data-state="empty"]')).toHaveLength(13);
    await expect(canvasElement.querySelectorAll('[data-state="unavailable"]')).toHaveLength(14);
    await expect(canvas.getByRole("meter", { name: "Calibration" })).toHaveAttribute(
      "aria-valuetext",
      "0 / 400 points",
    );
    await expect(canvas.getByRole("link", { name: "open on eveship.fit" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^https:\/\/eveship\.fit\/\?fit=esf1:/),
    );
  },
};

export const FittedRifter: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement }) => {
    const states = Array.from(canvasElement.querySelectorAll("[data-state]"), (slot) =>
      slot.getAttribute("data-state"),
    );
    await expect(states.filter((state) => state === "active")).toHaveLength(3);
    await expect(states.filter((state) => state === "overload")).toHaveLength(1);
    await expect(states.filter((state) => state === "online")).toHaveLength(3);
    await expect(states.filter((state) => state === "offline")).toHaveLength(1);
    await expect(canvasElement.querySelectorAll("[data-loaded]")).toHaveLength(4);

    await expect(canvas.getByRole("meter", { name: "CPU" })).not.toHaveAttribute("aria-valuenow", "0");
    await expect(canvas.getByRole("meter", { name: "Calibration" })).not.toHaveAttribute("aria-valuenow", "0");
  },
};

export const ClickToSwitch: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    const afterburner = () => canvas.getByRole("button", { name: /^1MN Afterburner II/ });
    await expect(afterburner()).toHaveAccessibleName("1MN Afterburner II, active");

    await userEvent.click(afterburner());
    await expect(afterburner()).toHaveAccessibleName("1MN Afterburner II, overload");
    await userEvent.click(afterburner());
    await expect(afterburner()).toHaveAccessibleName("1MN Afterburner II, offline");

    await userEvent.keyboard("{Shift>}");
    await userEvent.click(afterburner());
    await userEvent.keyboard("{/Shift}");
    await expect(afterburner()).toHaveAccessibleName("1MN Afterburner II, overload");

    const damageControl = () => canvas.getByRole("button", { name: /^Damage Control II/ });
    await userEvent.click(damageControl());
    await expect(damageControl()).toHaveAccessibleName("Damage Control II, offline");
    await userEvent.click(damageControl());
    await expect(damageControl()).toHaveAccessibleName("Damage Control II, online");
  },
};

export const ClickToSwitchRig: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    const rig = () => canvas.getByRole("button", { name: /^Small Projectile Burst Aerator I/ });
    await expect(rig()).toHaveAccessibleName("Small Projectile Burst Aerator I, online");

    await userEvent.click(rig());
    await expect(rig()).toHaveAccessibleName("Small Projectile Burst Aerator I, offline");
    await userEvent.click(rig());
    await expect(rig()).toHaveAccessibleName("Small Projectile Burst Aerator I, online");
  },
};

/** Focused, as it only takes the pointer while its slot is hovered, which a test cannot do. */
function focusAction(canvas: ReturnType<typeof within>, module: string, action: string, nth = 0): HTMLElement {
  const group = canvas.getAllByRole("group", { name: module })[nth]!;
  const button = within(group).getByRole("button", { name: action });
  button.focus();
  return button;
}

export const Unfit: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    focusAction(canvas, "1MN Afterburner II", "Unfit Module");
    await userEvent.keyboard("{Enter}");
    await expect(canvas.queryByRole("button", { name: /^1MN Afterburner II/ })).toBeNull();
    await expect(canvas.queryByRole("group", { name: "1MN Afterburner II" })).toBeNull();

    focusAction(canvas, "Small Projectile Burst Aerator I", "Unfit Module");
    await userEvent.keyboard("{Enter}");
    await expect(canvas.queryByRole("group", { name: "Small Projectile Burst Aerator I" })).toBeNull();
  },
};

export const RemoveCharge: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement, userEvent }) => {
    focusAction(canvas, "200mm AutoCannon II", "Remove Charge");
    await userEvent.keyboard("{Enter}");
    await expect(canvasElement.querySelectorAll("[data-loaded]")).toHaveLength(0);
    await expect(canvas.queryByRole("button", { name: "Remove Charge" })).toBeNull();
    await expect(canvas.getAllByRole("button", { name: /^200mm AutoCannon II/ })).toHaveLength(2);
  },
};

export const PutOfflineAndOnline: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    const afterburner = () => canvas.getByRole("button", { name: /^1MN Afterburner II/ });

    focusAction(canvas, "1MN Afterburner II", "Put Offline");
    await userEvent.keyboard("{Enter}");
    await expect(afterburner()).toHaveAccessibleName("1MN Afterburner II, offline");

    focusAction(canvas, "1MN Afterburner II", "Put Online");
    await userEvent.keyboard("{Enter}");
    await expect(afterburner()).toHaveAccessibleName("1MN Afterburner II, online");

    const rig = () => canvas.getByRole("button", { name: /^Small Projectile Burst Aerator I/ });
    focusAction(canvas, "Small Projectile Burst Aerator I", "Put Offline");
    await userEvent.keyboard("{Enter}");
    await expect(rig()).toHaveAccessibleName("Small Projectile Burst Aerator I, offline");
  },
};

const menuItems = (canvas: ReturnType<typeof within>) =>
  canvas.getAllByRole("menuitem").map((item: HTMLElement) => item.textContent);

export const ModuleMenu: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await fireEvent.contextMenu(canvas.getAllByRole("button", { name: /^200mm AutoCannon II/ })[0]!);
    await expect(menuItems(canvas)).toEqual([
      "Show Info",
      "Show Charge Info",
      "Remove Charge",
      "Set Filter for Slot",
      "Unfit",
      "Move to Cargo",
      "Put Offline",
    ]);
    await userEvent.click(canvas.getByRole("menuitem", { name: "Put Offline" }));
    await expect(canvas.queryByRole("menu")).toBeNull();
    await expect(canvas.getAllByRole("button", { name: /^200mm AutoCannon II/ })[0]).toHaveAccessibleName(
      "200mm AutoCannon II, offline",
    );

    await fireEvent.contextMenu(canvasElement.querySelector('[data-state="empty"]')!);
    await expect(menuItems(canvas)).toEqual(["Set Filter for Slot"]);
  },
};

export const StripFitting: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await fireEvent.contextMenu(canvasElement.querySelector("[data-centre]")!);
    await expect(menuItems(canvas)).toEqual(["Show Info", "Strip Fitting", "Strip to Cargo"]);
    await userEvent.click(canvas.getByRole("menuitem", { name: "Strip Fitting" }));
    await expect(canvasElement.querySelectorAll('[data-state="empty"]')).toHaveLength(12);
    await expect(canvas.getByRole("button", { name: /^Small Projectile Burst Aerator I/ })).toBeInTheDocument();
  },
};

/** Strip to Cargo takes off what Strip Fitting does, but into the cargo, without the charges. */
export const StripToCargo: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await fireEvent.contextMenu(canvasElement.querySelector("[data-centre]")!);
    await userEvent.click(canvas.getByRole("menuitem", { name: "Strip to Cargo" }));
    await expect(canvasElement.querySelectorAll('[data-state="empty"]')).toHaveLength(12);
    await expect(canvas.getByRole("button", { name: /^Small Projectile Burst Aerator I/ })).toBeInTheDocument();
    await fireEvent.contextMenu(canvasElement.querySelector("[data-centre]")!);
    await expect(menuItems(canvas)).toEqual(["Show Info"]);
  },
};

const augmented = {
  ship: { type_id: types.Rifter },
  items: [
    { type_id: types["High-grade Snake Alpha"], slot: { type: "implant", index: 1 }, state: "active" },
    { type_id: types["Synth Drop Booster"], slot: { type: "booster", index: 2 }, state: "active" },
    { type_id: types["Synth Exile Booster"], slot: { type: "booster", index: 1 }, state: "active" },
  ],
};

const filled = (canvasElement: HTMLElement, kind: "implant" | "booster") =>
  canvasElement.querySelectorAll(`[data-kind=${kind}][data-filled]`);

/** Ten numbered implant slots; the boosters by slot number, then an empty slot for the next. */
export const ImplantsAndBoosters: Story = {
  parameters: { fit: augmented },
  play: async ({ canvas, canvasElement }) => {
    const implants = Array.from(canvasElement.querySelectorAll("[data-kind=implant]"));
    await expect(implants.map((slot) => (slot.hasAttribute("data-filled") ? "filled" : slot.textContent))).toEqual([
      "filled",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
    ]);
    await expect(filled(canvasElement, "implant")).toHaveLength(1);

    await expect(canvasElement.querySelectorAll("[data-kind=booster]")).toHaveLength(3);
    await expect(canvas.getAllByRole("group").map((slot) => slot.getAttribute("aria-label"))).toEqual([
      "High-grade Snake Alpha",
      "Synth Exile Booster",
      "Synth Drop Booster",
    ]);
  },
};

/** Its action, its right-click menu, or dropping it in the middle of the wheel unfits an implant or booster. */
export const UnfitAugmentation: Story = {
  parameters: { fit: augmented },
  play: async ({ canvas, canvasElement, userEvent }) => {
    focusAction(canvas, "Synth Drop Booster", "Unfit Booster");
    await userEvent.keyboard("{Enter}");
    await expect(canvas.queryByRole("group", { name: "Synth Drop Booster" })).toBeNull();

    await fireEvent.contextMenu(filled(canvasElement, "implant")[0]!);
    await userEvent.click(canvas.getByRole("menuitem", { name: "Unfit" }));
    await expect(filled(canvasElement, "implant")).toHaveLength(0);

    const booster = canvas.getByRole("group", { name: "Synth Exile Booster" }).closest("[data-kind]")!;
    await dragAndDrop(booster.querySelector("[draggable=true]")!, canvasElement.querySelector("[data-centre]")!);
    await expect(canvas.queryByRole("group", { name: "Synth Exile Booster" })).toBeNull();
  },
};

export const AugmentationTooltip: Story = {
  parameters: { fit: augmented },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const implant = filled(canvasElement, "implant")[0]!;
    const status = within(implant as HTMLElement).getByText("Implant Slot 1");
    await expect(status).not.toBeVisible();
    await userEvent.hover(implant.querySelector("[draggable]")!);
    await expect(status).toBeVisible();

    const booster = canvas.getByRole("group", { name: "Synth Drop Booster" }).closest("[data-kind]")!;
    await userEvent.hover(booster.querySelector("[draggable=true]")!);
    await expect(canvas.getByText("Booster Slot 2")).toBeVisible();
  },
};

/** A read-only wheel leaves out the empty booster slot, and the implants when there are none. */
export const AugmentationsReadOnly: Story = {
  args: { readOnly: true },
  parameters: { fit: { ship: { type_id: types.Rifter }, items: [augmented.items[2]!] } },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelectorAll("[data-kind=implant]")).toHaveLength(0);
    await expect(canvasElement.querySelectorAll("[data-kind=booster]")).toHaveLength(1);
    await expect(canvas.getByRole("img", { name: "Synth Exile Booster" })).toBeVisible();
    await expect(canvasElement.querySelector("[data-marker=implant]")).toBeNull();
  },
};

/** A structure shows no implants or boosters. */
export const StructureWithoutAugmentations: Story = {
  parameters: { fit: { ship: types.Astrahus } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[data-kind]")).toBeNull();
  },
};

/** Nor does a container or a deployable: no pilot flies them. */
export const ContainerWithoutAugmentations: Story = {
  parameters: { fit: { ship: types["Giant Secure Container"] } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[data-kind]")).toBeNull();
  },
};

/** Implants an import left on a container still show, so they can be removed, but no empty slot for more. */
export const ContainerWithLeftoverImplant: Story = {
  parameters: {
    fit: { ship: { type_id: types["Giant Secure Container"] }, items: [augmented.items[0]!] },
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(filled(canvasElement, "implant")).toHaveLength(1);
    await expect(canvasElement.querySelectorAll("[data-kind=booster]")).toHaveLength(0);

    await fireEvent.contextMenu(filled(canvasElement, "implant")[0]!);
    await userEvent.click(canvas.getByRole("menuitem", { name: "Unfit" }));
    await expect(canvasElement.querySelector("[data-kind]")).toBeNull();
  },
};

export const DeployableWithoutAugmentations: Story = {
  parameters: { fit: { ship: types["Small Mobile Siphon Unit"] } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector("[data-kind]")).toBeNull();
  },
};

const lowSlots = (canvasElement: HTMLElement) =>
  Array.from(canvasElement.querySelectorAll("[data-state]")).slice(16, 20);
const moduleIn = (slot: Element) =>
  slot.querySelector("[role=button]")?.getAttribute("aria-label") ?? slot.getAttribute("data-state");

/** Dropping a fitted module on another of its rack swaps them; on an empty slot, it moves there. */
export const DragToMove: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement }) => {
    await dragAndDrop(
      canvas.getByRole("button", { name: /^Damage Control II/ }),
      canvas.getByRole("button", { name: /^Gyrostabilizer II/ }),
    );
    await expect(lowSlots(canvasElement).map(moduleIn)).toEqual([
      "Gyrostabilizer II, offline",
      "Damage Control II, online",
      "Empty Low Slot",
      "Empty Low Slot",
    ]);

    await dragAndDrop(canvas.getByRole("button", { name: /^Damage Control II/ }), lowSlots(canvasElement)[3]!);
    await expect(lowSlots(canvasElement).map(moduleIn)).toEqual([
      "Gyrostabilizer II, offline",
      "Empty Low Slot",
      "Empty Low Slot",
      "Damage Control II, online",
    ]);
  },
};

/** Dropping a fitted module with Ctrl held copies it, replacing what is there. */
export const DragToCopy: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement }) => {
    const dataTransfer = new DataTransfer();
    const setDragImage = spyOn(dataTransfer, "setDragImage");
    const damageControl = canvas.getByRole("button", { name: /^Damage Control II/ });
    await expect(canvas.getByRole("group", { name: "Damage Control II" })).toBeInTheDocument();
    await fireEvent.dragStart(damageControl, { dataTransfer });
    // The upright icon, not the slot, which the browser would draw with the icon turned against the slot's angle.
    const image = setDragImage.mock.calls[0]![0] as HTMLElement;
    await expect(image.querySelector("img")).toBeInTheDocument();
    await expect(image.closest("[draggable]")).not.toBe(image);
    await expect(await canvas.findByText("hold Ctrl to copy")).toBeInTheDocument();
    await expect(canvas.queryByRole("group", { name: "Damage Control II" })).toBeNull();
    const [, gyrostabilizer] = lowSlots(canvasElement);
    await waitFor(async () =>
      expect(await fireEvent.dragOver(gyrostabilizer!, { dataTransfer, ctrlKey: true })).toBe(false),
    );
    await fireEvent.drop(gyrostabilizer!, { dataTransfer, ctrlKey: true });
    await fireEvent.dragEnd(damageControl, { dataTransfer });
    await expect(lowSlots(canvasElement).map(moduleIn)).toEqual([
      "Damage Control II, online",
      "Damage Control II, online",
      "Empty Low Slot",
      "Empty Low Slot",
    ]);
    await expect(canvas.queryByText("hold Ctrl to copy")).toBeNull();
  },
};

/**
 * Chrome on Wayland reports Ctrl only on `dragstart`, not on the events after it; a module dragged with Ctrl held
 * from the start is still copied, and the next drag without it moves again.
 */
export const DragToCopyWithKeysOnlyAtStart: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement }) => {
    const dataTransfer = new DataTransfer();
    const damageControl = canvas.getByRole("button", { name: /^Damage Control II/ });
    await fireEvent.dragStart(damageControl, { dataTransfer, ctrlKey: true, altKey: true });
    const target = lowSlots(canvasElement)[2]!;
    await fireEvent.dragEnter(target, { dataTransfer });
    await waitFor(async () => expect(await fireEvent.dragOver(target, { dataTransfer })).toBe(false));
    await fireEvent.drop(target, { dataTransfer });
    await fireEvent.dragEnd(damageControl, { dataTransfer });
    await expect(lowSlots(canvasElement).map(moduleIn)).toEqual([
      "Damage Control II, online",
      "Gyrostabilizer II, offline",
      "Damage Control II, online",
      "Empty Low Slot",
    ]);

    await dragAndDrop(canvas.getByRole("button", { name: /^Gyrostabilizer II/ }), lowSlots(canvasElement)[3]!);
    await expect(lowSlots(canvasElement).map(moduleIn)).toEqual([
      "Damage Control II, online",
      "Empty Low Slot",
      "Damage Control II, online",
      "Gyrostabilizer II, offline",
    ]);
  },
};

/** A module does not go in a slot of another rack. */
export const DragToOtherRack: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement }) => {
    const dataTransfer = new DataTransfer();
    const damageControl = canvas.getByRole("button", { name: /^Damage Control II/ });
    await fireEvent.dragStart(damageControl, { dataTransfer });
    const emptyMedium = canvasElement.querySelectorAll("[data-state]")[10]!;
    await expect(emptyMedium).toHaveAttribute("data-state", "empty");
    await waitFor(async () =>
      expect(await fireEvent.dragOver(lowSlots(canvasElement)[2]!, { dataTransfer })).toBe(false),
    );
    await expect(await fireEvent.dragOver(emptyMedium, { dataTransfer })).toBe(true);
    await fireEvent.drop(emptyMedium, { dataTransfer });
    await fireEvent.dragEnd(damageControl, { dataTransfer });
    await expect(moduleIn(lowSlots(canvasElement)[0]!)).toBe("Damage Control II, online");
  },
};

/** Dragging over a slot previews the drop there, until the drag leaves the wheel. */
export const DragPreview: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement }) => {
    const previewed = () =>
      Array.from(canvasElement.querySelectorAll("[data-state]"), (slot) => slot.hasAttribute("data-preview"))
        .map((preview, index) => (preview ? index : undefined))
        .filter((index) => index !== undefined);
    const [, gyrostabilizer, empty] = lowSlots(canvasElement);
    const dataTransfer = new DataTransfer();
    const damageControl = canvas.getByRole("button", { name: /^Damage Control II/ });
    await fireEvent.dragStart(damageControl, { dataTransfer });

    await waitFor(async () => {
      await fireEvent.dragEnter(empty!, { dataTransfer });
      await expect(previewed()).toEqual([18]);
    });

    await fireEvent.dragEnter(gyrostabilizer!, { dataTransfer });
    await fireEvent.dragLeave(empty!, { dataTransfer, relatedTarget: gyrostabilizer });
    await waitFor(() => expect(previewed()).toEqual([16, 17]));

    await fireEvent.dragLeave(gyrostabilizer!, { dataTransfer, relatedTarget: document.body });
    await waitFor(() => expect(previewed()).toEqual([]));
    await fireEvent.dragEnd(damageControl, { dataTransfer });
  },
};

/** Dropping a fitted module, or a rig, in the middle of the wheel unfits it. */
export const DragToUnfit: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement }) => {
    const centre = canvasElement.querySelector("[data-centre]")!;
    await dragAndDrop(canvas.getByRole("button", { name: /^Gyrostabilizer II/ }), centre);
    await expect(canvas.queryByRole("button", { name: /^Gyrostabilizer II/ })).toBeNull();

    const rig = canvas.getByRole("group", { name: "Small Projectile Burst Aerator I" }).closest("[data-state]")!;
    await dragAndDrop(rig.querySelector("[draggable]")!, centre);
    await expect(canvas.queryByRole("group", { name: "Small Projectile Burst Aerator I" })).toBeNull();
  },
};

export const ModuleTooltip: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    const autocannon = canvas.getByRole("button", { name: "200mm AutoCannon II, active" });
    const slot = within(autocannon.closest<HTMLElement>("[data-state]")!);
    const status = slot.getByText("Active Module");
    await expect(status).not.toBeVisible();

    await userEvent.hover(autocannon);
    await expect(status).toBeVisible();
    await expect(slot.getByText("120 EMP S")).toBeVisible();
    const tooltip = status.getBoundingClientRect();
    const { left, right } = autocannon.getBoundingClientRect();
    await expect(tooltip.right).toBeGreaterThan(left);
    await expect(tooltip.left).toBeLessThan(right);

    await userEvent.click(autocannon);
    await expect(slot.getByText("Overheated Module")).toBeVisible();

    await userEvent.unhover(autocannon);
    await expect(status).not.toBeVisible();
  },
};

export const Modes: Story = {
  parameters: { fit: { ship: types.Confessor } },
  play: async ({ canvas, userEvent }) => {
    const modes = within(canvas.getByRole("radiogroup", { name: "Mode" })).getAllByRole("radio");
    await expect(modes.map((mode) => mode.getAttribute("aria-label"))).toEqual([
      "Confessor Defense Mode",
      "Confessor Sharpshooter Mode",
      "Confessor Propulsion Mode",
    ]);
    await expect(modes[0]).toBeChecked();

    await userEvent.click(modes[1]!);
    await expect(canvas.getByRole("radio", { name: "Confessor Sharpshooter Mode" })).toBeChecked();
  },
};

export const ModesReadOnly: Story = {
  args: { readOnly: true },
  parameters: { fit: { ship: types.Confessor } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("radio", { name: "Confessor Defense Mode" })).toBeChecked();
    for (const mode of within(canvas.getByRole("radiogroup", { name: "Mode" })).getAllByRole("radio")) {
      await expect(mode).toBeDisabled();
    }
  },
};

/** The ship in 3D by default, until 2D is picked; the pick is kept. */
export const ShipView: Story = {
  parameters: { fit: rifter },
  beforeEach: () => {
    localStorage.removeItem("eveshipfit.hull-view");
    return () => localStorage.removeItem("eveshipfit.hull-view");
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole("radio", { name: "3D" })).toBeChecked();
    await waitFor(() => expect(canvasElement.querySelector("canvas[data-shown]")).not.toBeNull(), { timeout: 15_000 });
    await expect(canvasElement.querySelector('img[src^="/hologram/"]')).toBeNull();

    await userEvent.click(canvas.getByRole("radio", { name: "2D" }));
    await expect(canvasElement.querySelector("canvas")).toBeNull();
    await expect(canvasElement.querySelector('img[src^="/hologram/"]')).not.toBeNull();
    await expect(localStorage.getItem("eveshipfit.hull-view")).toBe("2d");
  },
};

/** Without a hologram, the wheel shows EVE's render, and nothing to pick. */
export const ShipViewWithoutHologram: Story = {
  parameters: { fit: rifter, hologram: false },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByRole("radiogroup", { name: "Ship view" })).toBeNull();
    await expect(canvasElement.querySelector('img[src*="/types/587/render"]')).not.toBeNull();
  },
};

/** Nothing on a read-only wheel can be pressed or dragged, nor shows its actions. */
export const ReadOnly: Story = {
  args: { readOnly: true },
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-state="active"]')).toHaveLength(3);
    await expect(canvas.queryByRole("button")).toBeNull();
    await expect(canvas.queryByRole("group")).toBeNull();
    await expect(canvasElement.querySelector("[draggable=true]")).toBeNull();
    await expect(canvasElement.querySelector("[data-centre]")).toBeNull();
    await expect(canvas.queryByRole("radiogroup", { name: "Ship view" })).toBeNull();
    await expect(canvasElement.querySelector('img[src^="/hologram/"]')).not.toBeNull();
    await expect(canvas.getByRole("img", { name: "1MN Afterburner II, active" })).toBeVisible();
    await expect(canvas.getAllByRole("img", { name: "Empty Low Slot" }).length).toBeGreaterThan(0);
  },
};

export const HideStats: Story = {
  args: { hideStats: true },
  parameters: { fit: rifter },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-state="active"]')).toHaveLength(3);
    await expect(canvas.queryByRole("meter")).toBeNull();
    await expect(canvas.queryByRole("img", { name: /turret|launcher/i })).toBeNull();
    await expect(canvasElement.querySelector("[data-scales]")).toBeNull();
  },
};

/** Storybook's `userEvent` cannot drag, so the events are fired as a browser would. */
async function dragAndDrop(from: Element, to: Element) {
  const dataTransfer = new DataTransfer();
  await fireEvent.dragStart(from, { dataTransfer });
  await waitFor(async () => expect(await fireEvent.dragOver(to, { dataTransfer })).toBe(false));
  await fireEvent.drop(to, { dataTransfer });
  await fireEvent.dragEnd(from, { dataTransfer });
}
