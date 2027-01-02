import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor, within } from "storybook/test";

import { ItemBrowser } from "../ItemBrowser/ItemBrowser";
import { ShipStatistics } from "../ShipStatistics/ShipStatistics";
import { dragAndDrop } from "./dragAndDrop";
import { FittingWindow } from "./FittingWindow";

const meta = {
  component: FittingWindow,
  args: {
    browser: <ItemBrowser />,
    statistics: <ShipStatistics />,
  },
} satisfies Meta<typeof FittingWindow>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Hovering a beacon previews it in ShipStatistics & Active Effects; double-click applies it (never removes on repeat click). */
export const HoverPreviewAndApplyBeacon: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Effects" }));

    const panel = within(canvas.getByRole("tabpanel"));
    await userEvent.type(panel.getByRole("searchbox"), "class 1 pulsar");
    const pulsar = within(canvas.getByRole("list", { name: "Effects" })).getByRole("button", {
      name: "Class 1 Pulsar",
    });

    const shieldStat = canvas.getByRole("group", { name: "Shield Hitpoints / Recharge Time" });
    const baseShieldText = shieldStat.textContent;
    await expect(canvas.queryByRole("region", { name: "Active Effects" })).toBeNull();

    // Hover previews the beacon in both ShipStatistics and Active Effects.
    await userEvent.hover(pulsar);
    await waitFor(() => expect(canvas.getByRole("region", { name: "Active Effects" })).toBeVisible());
    await expect(shieldStat.textContent).not.toBe(baseShieldText);

    await userEvent.unhover(pulsar);
    await waitFor(() => expect(canvas.queryByRole("region", { name: "Active Effects" })).toBeNull());
    await expect(shieldStat.textContent).toBe(baseShieldText);

    // Double-click applies the beacon; double-clicking again never removes it.
    await userEvent.dblClick(pulsar);
    await expect(canvas.getByRole("region", { name: "Active Effects" })).toBeVisible();
    await expect(shieldStat.textContent).not.toBe(baseShieldText);

    await userEvent.dblClick(pulsar);
    await expect(canvas.getByRole("region", { name: "Active Effects" })).toBeVisible();
    await expect(
      within(canvas.getByRole("region", { name: "Active Effects" })).getAllByText("Class 1 Pulsar"),
    ).toHaveLength(1);

    // Show Info button opens ItemInfo with the curated beacon label.
    await userEvent.click(panel.getByRole("button", { name: "Show Info on Class 1 Pulsar" }));
    await expect(canvas.getByRole("region", { name: "Info on Class 1 Pulsar" })).toBeVisible();
  },
};

/** Dragging a beacon from the Effects tab onto the fitting wheel centre applies it to the fit. */
export const DragBeaconOntoWheel: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Effects" }));

    const panel = within(canvas.getByRole("tabpanel"));
    await userEvent.type(panel.getByRole("searchbox"), "electrical weather (tier 3)");
    const electrical = within(canvas.getByRole("list", { name: "Effects" })).getByRole("button", {
      name: "Electrical Weather (Tier 3)",
    });

    const centre = canvas.getByRole("region", { name: "Fitting" }).querySelector<HTMLElement>("[data-centre]")!;
    await dragAndDrop(electrical, centre);

    const activeEffects = within(await waitFor(() => canvas.getByRole("region", { name: "Active Effects" })));
    await expect(activeEffects.getByText("Electrical Weather (Tier 3)")).toBeVisible();
  },
};
