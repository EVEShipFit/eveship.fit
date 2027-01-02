import { beaconSourceId } from "@eveshipfit/fitting";
import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import { expect, waitFor, within } from "storybook/test";

import { ActiveEffectsStats } from "./ActiveEffectsStats";
import { ShipStatistics } from "./ShipStatistics";

const CLASS_1_PULSAR = 30844;
const ELECTRICAL_TIER_2 = 47382;
const ELECTRICAL_TIER_3 = 47383;

const meta = {
  component: ShipStatistics,
} satisfies Meta<typeof ShipStatistics>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A single active wormhole beacon listed at the bottom of ShipStatistics. */
export const SingleBeacon: Story = {
  parameters: {
    incoming: [{ kind: "beacon", id: beaconSourceId(CLASS_1_PULSAR), typeId: CLASS_1_PULSAR, online: true }],
  },
  play: async ({ canvas, userEvent }) => {
    const statistics = canvas.getByRole("region", { name: "Statistics" });
    const sections = canvas.getAllByRole("region").filter((region) => region !== statistics);
    await expect(sections.at(-1)).toHaveAttribute("aria-label", "Active Effects");

    const activeEffects = within(canvas.getByRole("region", { name: "Active Effects" }));
    await expect(activeEffects.getByText("Class 1 Pulsar")).toBeVisible();
    await expect(activeEffects.getByRole("button", { name: "Put Class 1 Pulsar offline" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    const shieldRow = activeEffects.getByText("Shield Capacity").closest("[tabindex]")!;
    await expect(shieldRow).toHaveAttribute("data-polarity", "good");
    await userEvent.hover(shieldRow);
    await waitFor(() => expect(canvas.getByText("Source: Class 1 Pulsar")).toBeVisible());
    await expect(canvas.getByText("Modifier: +30%")).toBeVisible();
  },
};

/** Multiple competing beacons render overridden buffs dimmed with strikethrough and name the winning source in the tooltip. */
export const CompetingBeacons: Story = {
  parameters: {
    incoming: [
      { kind: "beacon", id: beaconSourceId(ELECTRICAL_TIER_2), typeId: ELECTRICAL_TIER_2, online: true },
      { kind: "beacon", id: beaconSourceId(ELECTRICAL_TIER_3), typeId: ELECTRICAL_TIER_3, online: true },
    ],
  },
  play: async ({ canvas, userEvent }) => {
    const activeEffects = within(canvas.getByRole("region", { name: "Active Effects" }));
    await expect(activeEffects.getByText("Electrical Weather (Tier 2)")).toBeVisible();
    await expect(activeEffects.getByText("Electrical Weather (Tier 3)")).toBeVisible();

    const tier2List = within(activeEffects.getByRole("list", { name: "Electrical Weather (Tier 2) effects" }));
    const overriddenRow = tier2List.getByText("EM Resistance penalty").closest("[tabindex]")!;
    await expect(overriddenRow).toHaveAttribute("data-overridden", "true");

    await userEvent.hover(overriddenRow);
    await waitFor(() => expect(canvas.getByText("Overridden by: Electrical Weather (Tier 3)")).toBeVisible());
  },
};

/** An offline beacon stays listed dimmed with muted modifier values and can be brought back online. */
export const OfflineBeacon: Story = {
  parameters: {
    incoming: [{ kind: "beacon", id: beaconSourceId(CLASS_1_PULSAR), typeId: CLASS_1_PULSAR, online: false }],
  },
  play: async ({ canvas, userEvent }) => {
    const activeEffects = within(canvas.getByRole("region", { name: "Active Effects" }));
    const toggle = activeEffects.getByRole("button", { name: "Put Class 1 Pulsar online" });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(toggle.closest("[data-offline]")).not.toBeNull();

    const shieldRow = activeEffects.getByText("Shield Capacity").closest("[tabindex]")!;
    await expect(shieldRow).not.toHaveAttribute("data-polarity");
    await userEvent.hover(shieldRow);
    await waitFor(() => expect(canvas.getByText("Source: Class 1 Pulsar (Offline)")).toBeVisible());
  },
};

/** Hovering the online/offline toggle previews the stat change; clicking toggles; Remove hides the section when empty. */
export const ToggleHoverPreviewAndRemove: Story = {
  parameters: {
    incoming: [{ kind: "beacon", id: beaconSourceId(CLASS_1_PULSAR), typeId: CLASS_1_PULSAR, online: true }],
  },
  play: async ({ canvas, userEvent }) => {
    const activeEffects = within(canvas.getByRole("region", { name: "Active Effects" }));
    const shieldStat = canvas.getByRole("group", { name: "Shield Hitpoints / Recharge Time" });
    const boostedText = shieldStat.textContent;

    const toggle = activeEffects.getByRole("button", { name: "Put Class 1 Pulsar offline" });
    await userEvent.hover(toggle);
    await waitFor(() => expect(shieldStat.textContent).not.toBe(boostedText));
    await userEvent.unhover(toggle);
    await waitFor(() => expect(shieldStat.textContent).toBe(boostedText));

    await userEvent.click(toggle);
    await expect(activeEffects.getByRole("button", { name: "Put Class 1 Pulsar online" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    await userEvent.pointer({ keys: "[MouseRight]", target: activeEffects.getByText("Class 1 Pulsar") });
    const menu = within(canvas.getByRole("menu"));
    await expect(menu.getByRole("menuitem", { name: "Show Info" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Put Online" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Remove" })).toBeVisible();
    await userEvent.click(menu.getByRole("menuitem", { name: "Put Online" }));
    await expect(activeEffects.getByRole("button", { name: "Put Class 1 Pulsar offline" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await userEvent.click(activeEffects.getByRole("button", { name: "Remove Class 1 Pulsar" }));
    await expect(canvas.queryByRole("region", { name: "Active Effects" })).toBeNull();
  },
};

export const AtUiScale150: Story = {
  decorators: [(Story) => <div style={{ "--esf-scale": 1.5 } as CSSProperties}>{Story()}</div>],
  parameters: {
    incoming: [{ kind: "beacon", id: beaconSourceId(CLASS_1_PULSAR), typeId: CLASS_1_PULSAR, online: true }],
  },
  render: () => <ShipStatistics />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Statistics" }).getBoundingClientRect().width).toBe(420);
    await expect(canvas.getByRole("region", { name: "Active Effects" })).toBeVisible();
  },
};

/** Standalone section renders nothing when no effects are active. */
export const StandaloneEmpty: Story = {
  render: () => <ActiveEffectsStats />,
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("region", { name: "Active Effects" })).toBeNull();
  },
};
