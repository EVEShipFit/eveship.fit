import type { Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import { expect, spyOn, waitFor, within } from "storybook/test";

import { ItemBrowser } from "../ItemBrowser/ItemBrowser";
import { ShipStatistics } from "../ShipStatistics/ShipStatistics";
import { dragAndDrop } from "./dragAndDrop";
import { FittingWindow } from "./FittingWindow";
import { rifter, broken, keepstar } from "./storyFits";

const meta = {
  component: FittingWindow,
} satisfies Meta<typeof FittingWindow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const EmptyRifter: Story = {
  play: async ({ canvas }) => {
    const window = canvas.getByRole("region", { name: "Fitting Window" });
    const { width, height } = window.getBoundingClientRect();
    await expect(width).toBe(708);
    await expect(height).toBe(694);

    await expect(canvas.getByRole("region", { name: "Fitting" })).toBeInTheDocument();
    await expect(canvas.getByText("Rifter")).toBeInTheDocument();
    await expect(canvas.queryByRole("img", { name: /^Fitting|^Missing/ })).toBeNull();
    await expect(canvas.getAllByRole("button", { name: /of 1$/ })).toHaveLength(1);
    await expect(canvas.queryByRole("button", { name: "Statistics" })).toBeNull();
    await expect(canvas.queryByRole("button", { name: "Item Browser" })).toBeNull();
  },
};

/** Clicking the name renames the fit; Escape keeps the old name, and an empty one shows the hull's. */
export const RenameFit: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Rifter" }));
    await expect(canvas.getByRole("textbox", { name: "Fit Name" })).toHaveFocus();
    await userEvent.keyboard("Brawler{Enter}");
    await expect(canvas.queryByRole("textbox", { name: "Fit Name" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Brawler" })).toHaveFocus();

    await userEvent.click(canvas.getByRole("button", { name: "Brawler" }));
    await expect(canvas.getByRole("textbox", { name: "Fit Name" })).toHaveValue("Brawler");
    await userEvent.keyboard("Kiter{Escape}");
    await expect(canvas.getByRole("button", { name: "Brawler" })).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "Brawler" }));
    await userEvent.clear(canvas.getByRole("textbox", { name: "Fit Name" }));
    await userEvent.tab();
    await expect(canvas.getByRole("button", { name: "Rifter" })).toBeVisible();
  },
};

export const WithItemBrowser: Story = {
  args: { browser: <ItemBrowser /> },
  play: async ({ canvas, userEvent }) => {
    const window = canvas.getByRole("region", { name: "Fitting Window" });
    const fitting = canvas.getByRole("region", { name: "Fitting" });
    const button = canvas.getByRole("button", { name: "Item Browser" });
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByRole("region", { name: "Item Browser" })).toBeVisible();
    await waitFor(() => expect(window.getBoundingClientRect().width).toBe(1108));
    const left = fitting.getBoundingClientRect().left;

    await userEvent.click(button);
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(canvas.queryByRole("region", { name: "Item Browser" })).toBeNull());
    await waitFor(() => expect(window.getBoundingClientRect().width).toBe(708));
    await expect(fitting.getBoundingClientRect().left).toBe(left - 400);

    await userEvent.click(button);
    await waitFor(() => expect(canvas.getByRole("region", { name: "Item Browser" })).toBeVisible());
  },
};

export const SimulateShip: Story = {
  args: { browser: <ItemBrowser /> },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "slasher");
    await userEvent.click(canvas.getByRole("button", { name: "Frigate" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Minmatar/ }));
    await userEvent.click(canvas.getByRole("button", { name: "Simulate Slasher" }));

    const history = within(canvas.getByRole("group", { name: "Simulation History" }));
    await expect(history.getByRole("button", { current: true })).toHaveAccessibleName("2 of 2");
    await expect(canvas.getAllByText("Slasher")).toHaveLength(2);
  },
};

export const HoverHistory: Story = {
  ...SimulateShip,
  play: async (context) => {
    await SimulateShip.play!(context);
    const { canvas, userEvent } = context;
    const entry = within(canvas.getByRole("group", { name: "Simulation History" })).getByRole("button", {
      name: "1 of 2",
    });

    await userEvent.hover(entry);
    await expect(canvas.getByRole("button", { name: "Rifter" })).toBeVisible();
    await userEvent.unhover(entry);
    await expect(canvas.queryByRole("button", { name: "Rifter" })).toBeNull();
  },
};

export const Placeholder: Story = {
  args: {
    browser: <ItemBrowser />,
    statistics: <ShipStatistics />,
    placeholder: "To start, drag a hull here from the left,\nor right-click it and pick Simulate Ship.",
  },
  parameters: { fit: null },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Fitting" })).toHaveTextContent(
      "To start, drag a hull here from the left, or right-click it and pick Simulate Ship.",
    );
    await expect(canvas.queryByText("Rifter")).toBeNull();
    await expect(canvas.queryByRole("group", { name: "Simulation History" })).toBeNull();
    await expect(canvas.queryByRole("button", { name: "Statistics" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Item Browser" })).toBeVisible();
  },
};

/** Dropping a hull on the placeholder simulates it. */
export const DropHullOnPlaceholder: Story = {
  args: {
    browser: <ItemBrowser />,
    placeholder: "To start, drag a hull here from the left,\nor right-click it and pick Simulate Ship.",
  },
  parameters: { fit: null },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "slasher");
    await userEvent.click(canvas.getByRole("button", { name: "Frigate" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Minmatar/ }));
    const placeholder = canvas.getByText(/^To start/);
    await dragAndDrop(canvas.getByRole("button", { name: "Slasher" }), placeholder);

    await userEvent.clear(canvas.getByRole("searchbox", { name: "Search" }));
    await userEvent.click(canvas.getByRole("button", { name: "Current Hull" }));
    await expect(
      within(canvas.getByRole("list", { name: "Hulls" })).getAllByRole("button", { name: /^Simulate / }),
    ).toHaveLength(1);
    await expect(canvas.getByRole("button", { name: "Simulate Slasher" })).toBeVisible();
  },
};

/** Simulate Ship on the placeholder picks the hull, also a Rifter. */
export const SimulateRifterOnPlaceholder: Story = {
  args: {
    browser: <ItemBrowser />,
    placeholder: "To start, drag a hull here from the left,\nor right-click it and pick Simulate Ship.",
  },
  parameters: { fit: null },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Frigate" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Minmatar/ }));
    await userEvent.pointer({ keys: "[MouseRight]", target: canvas.getByRole("button", { name: "Rifter" }) });
    await userEvent.click(canvas.getByRole("menuitem", { name: "Simulate Ship" }));

    await expect(canvas.queryByText(/^To start/)).toBeNull();
    await expect(canvas.getByRole("group", { name: "Simulation History" })).toBeVisible();
  },
};

/** The link icon next to the fit name copies a link to the fit. */
export const LinkFit: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    const writeText = spyOn(navigator.clipboard, "writeText").mockResolvedValue();

    await userEvent.click(canvas.getByRole("button", { name: "Link Fit" }));
    await expect(writeText).toHaveBeenLastCalledWith(expect.stringMatching(/^https:\/\/eveship\.fit\/\?fit=esf1:/));
    await expect(await canvas.findByText("Link copied")).toBeVisible();
  },
};

/** A refused clipboard shows the link to copy by hand. */
export const LinkFitRefused: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Denied"));

    await userEvent.click(canvas.getByRole("button", { name: "Link Fit" }));
    const dialog = within(await canvas.findByRole("dialog", { name: "Link Fit" }));
    await expect(dialog.getByRole<HTMLTextAreaElement>("textbox").value).toMatch(
      /^https:\/\/eveship\.fit\/\?fit=esf1:/,
    );
  },
};

export const LoadFit: Story = {
  args: { browser: <ItemBrowser /> },
  parameters: { localFits: [{ ...rifter, name: "Saved Rifter" }] },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "saved");
    await userEvent.click(canvas.getByRole("button", { name: "Frigate" }));
    await userEvent.click(canvas.getByRole("button", { name: /^Minmatar/ }));
    const hulls = within(canvas.getByRole("list", { name: "Hulls" }));
    await userEvent.click(hulls.getByRole("button", { name: "Rifter" }));
    await userEvent.click(hulls.getByRole("button", { name: "Saved Rifter" }));

    const history = within(canvas.getByRole("group", { name: "Simulation History" }));
    await expect(history.getByRole("button", { current: true })).toHaveAccessibleName("2 of 2");
    await expect(canvas.getAllByText("Saved Rifter")).toHaveLength(2);
    await expect(canvas.getByRole("button", { name: /^Rocket Launcher II/ })).toBeInTheDocument();
  },
};

/** A preview colours what it leaves of CPU and power grid: green for more, red for less. */
export const PreviewResources: Story = {
  args: { browser: <ItemBrowser /> },
  play: async ({ canvas, userEvent }) => {
    const cpu = canvas.getByText("CPU").parentElement!;
    const powerGrid = canvas.getByText("Power Grid").parentElement!;
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(canvas.getByRole("searchbox", { name: "Search" }), "co-processor ii");
    const row = canvas.getByRole("button", { name: "Co-Processor II" });

    await userEvent.hover(row);
    await waitFor(() => expect(cpu).toHaveAttribute("data-change", "better"));
    await expect(powerGrid).toHaveAttribute("data-change", "worse");

    await userEvent.unhover(row);
    await waitFor(() => expect(cpu).not.toHaveAttribute("data-change"));
    await expect(powerGrid).not.toHaveAttribute("data-change");
  },
};

export const ResourceTooltips: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.hover(canvas.getByText("CPU"));
    await expect(canvas.getByText("CPU Output")).toBeVisible();

    await userEvent.hover(canvas.getByText("Power Grid"));
    await expect(canvas.getByText("Powergrid Output")).toBeVisible();
  },
};

export const WithBoth: Story = {
  args: { browser: <ItemBrowser />, statistics: <ShipStatistics /> },
  play: async ({ canvas }) => {
    const window = canvas.getByRole("region", { name: "Fitting Window" });
    await waitFor(() => expect(window.getBoundingClientRect().width).toBe(1380));
    await expect(canvas.getByRole("region", { name: "Item Browser" })).toBeVisible();
    await expect(canvas.getByRole("region", { name: "Statistics" })).toBeVisible();
  },
};

export const WithStatistics: Story = {
  args: { statistics: <ShipStatistics /> },
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    const window = canvas.getByRole("region", { name: "Fitting Window" });
    const button = canvas.getByRole("button", { name: "Statistics" });
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByRole("region", { name: "Statistics" })).toBeVisible();
    await waitFor(() => expect(window.getBoundingClientRect().width).toBe(980));

    await userEvent.click(button);
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(canvas.queryByRole("region", { name: "Statistics" })).toBeNull());
    await waitFor(() => expect(window.getBoundingClientRect().width).toBe(708));

    await userEvent.click(button);
    await waitFor(() => expect(canvas.getByRole("region", { name: "Statistics" })).toBeVisible());
  },
};

export const Preview: Story = {
  args: { statistics: <ShipStatistics />, preview: true },
  parameters: { fit: rifter },
  play: async ({ canvas }) => {
    const window = canvas.getByRole("region", { name: "Fitting Window" });
    await waitFor(() => expect(window.getBoundingClientRect().width).toBe(980));
    await expect(canvas.getByRole("region", { name: "Statistics" })).toBeVisible();
    await expect(canvas.getByText("Storybook Rifter")).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Storybook Rifter" })).toBeNull();
    await expect(canvas.queryByRole("group", { name: "Simulation History" })).toBeNull();
    await expect(canvas.queryByRole("button", { name: "Statistics" })).toBeNull();
    const fitting = within(canvas.getByRole("region", { name: "Fitting" }));
    await expect(fitting.queryByRole("button")).toBeNull();
    await expect(canvas.getByRole("group", { name: "Cargo Hold" })).toHaveTextContent(/\/140\.0m3$/);
    await expect(canvas.queryByRole("button", { name: "Cargo Hold" })).toBeNull();
    await expect(canvas.queryByRole("button", { name: "Drone Bay" })).toBeNull();
    await expect(canvas.getByRole("link", { name: "generated by eveship.fit" })).toBeInTheDocument();
  },
};

/** Nothing on a structure's preview can be changed either: not its services, nor its fighters. */
export const PreviewStructure: Story = {
  args: { statistics: <ShipStatistics />, preview: true },
  parameters: { fit: keepstar },
  play: async ({ canvas, canvasElement }) => {
    const services = within(canvas.getByRole("group", { name: "Structure Services" }));
    await expect(services.queryByRole("button")).toBeNull();
    await expect(services.queryByRole("group")).toBeNull();
    await expect(canvasElement.querySelector("[draggable=true]")).toBeNull();
    await expect(canvas.getByRole("group", { name: "Fighter Bay" })).toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "Fighter Bay" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Manage" })).toHaveAttribute("aria-disabled");
  },
};

export const FittedRifter: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Storybook Rifter")).toBeInTheDocument();
    await expect(canvas.getByText("CPU").parentElement).toHaveTextContent(/^CPU\d+\.\d\/\d+\.\d$/);
    await expect(canvas.getByText("Power Grid").parentElement).toHaveTextContent(/^Power Grid\d+\.\d\/\d+\.\d$/);
    await expect(canvas.getByRole("button", { name: "Cargo Hold" })).toHaveTextContent("0.3/140.0m3");
    await expect(canvas.getByRole("button", { name: "Drone Bay" })).toHaveTextContent("0.0/0.0m3");
  },
};

export const Broken: Story = {
  parameters: { fit: broken, character: { skills: {} } },
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole("img", { name: /^Missing Skills: \d+$/ })).toBeInTheDocument();
    await expect(canvas.getByRole("img", { name: "Fitting Errors: 1" })).toBeInTheDocument();
    await expect(canvas.getByRole("img", { name: "Fitting Warnings: 4" })).toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "Cargo Hold" })).toHaveAttribute("data-over");

    const errors = canvas.getByRole("img", { name: "Fitting Errors: 1" });
    await expect(errors).toHaveAccessibleDescription(
      "Medium Projectile Burst Aerator I: rig size does not match the ship",
    );
    await userEvent.hover(errors);
    await expect(canvas.getByText("Fitting Alert")).toBeVisible();

    const warnings = canvas.getByRole("img", { name: "Fitting Warnings: 4" });
    await expect(warnings).toHaveAccessibleDescription(/Cargo hold overloaded/);
    await expect(warnings).toHaveAccessibleDescription(/Too many drones launched/);
    await userEvent.hover(warnings);
    await expect(canvas.getByText("Fitting Warning")).toBeVisible();

    const skills = canvas.getByRole("img", { name: /^Missing Skills: \d+$/ });
    await expect(skills).toHaveAccessibleDescription(/Gunnery II/);
    await userEvent.hover(skills);
    await expect(canvas.getByText("Missing Skills")).toBeVisible();
  },
};

export const History: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    const history = within(canvas.getByRole("group", { name: "Simulation History" }));
    const afterburner = () => canvas.getByRole("button", { name: /^1MN Afterburner II/ });

    await userEvent.click(afterburner());
    await userEvent.click(afterburner());
    await expect(afterburner()).toHaveAccessibleName("1MN Afterburner II, offline");
    await expect(history.getByRole("button", { current: true })).toHaveAccessibleName("3 of 3");

    await userEvent.click(history.getByRole("button", { name: "1 of 3" }));
    await expect(afterburner()).toHaveAccessibleName("1MN Afterburner II, active");

    await userEvent.click(canvas.getByRole("button", { name: /^Damage Control II/ }));
    await expect(history.getByRole("button", { current: true })).toHaveAccessibleName("4 of 4");
    await userEvent.click(history.getByRole("button", { name: "3 of 4" }));
    await expect(afterburner()).toHaveAccessibleName("1MN Afterburner II, offline");
  },
};

export const AtUiScale150: Story = {
  parameters: { fit: rifter },
  decorators: [(Story) => <div style={{ "--esf-scale": 1.5 } as CSSProperties}>{Story()}</div>],
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("region", { name: "Fitting Window" }).getBoundingClientRect().width).toBe(1062);
    await expect(canvas.getByRole("region", { name: "Fitting" }).getBoundingClientRect().width).toBe(858);
  },
};
