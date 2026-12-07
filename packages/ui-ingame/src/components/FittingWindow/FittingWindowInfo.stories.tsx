import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, waitFor, within } from "storybook/test";

import { ItemBrowser } from "../ItemBrowser/ItemBrowser";
import { dragAndDrop } from "./dragAndDrop";
import { FittingWindow } from "./FittingWindow";
import { types, rifter } from "./storyFits";

const meta = {
  component: FittingWindow,
} satisfies Meta<typeof FittingWindow>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Show Info opens next to the slot, with the values on the fit. */
export const ShowInfo: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    within(canvas.getByRole("group", { name: "Small Shield Extender II" }))
      .getByRole("button", { name: "Show Info" })
      .focus();
    await userEvent.keyboard("{Enter}");
    const info = canvas.getByRole("region", { name: "Info on Small Shield Extender II" });
    await expect(within(info).getByText("Fitted · Mid Slot 2")).toBeVisible();
    await expect(within(info).getByText("Powergrid Usage").closest("dt")!.nextElementSibling).toHaveAttribute(
      "data-change",
      "better",
    );

    const autocannon = canvas.getAllByRole("group", { name: "200mm AutoCannon II" })[0]!;
    within(autocannon).getAllByRole("button", { name: "Show Info" })[0]!.focus();
    await userEvent.keyboard("{Enter}");
    const charge = canvas.getByRole("region", { name: "Info on EMP S" });
    await expect(within(charge).getByText("Loaded · High Slot 1")).toBeVisible();

    await userEvent.click(within(charge).getByRole("button", { name: "Close" }));
    await expect(canvas.queryByRole("region", { name: /^Info on/ })).toBeNull();
  },
};

/** Mutate opens next to the slot; picking a mutaplasmid and rolling count in the fit. */
export const Mutate: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    const extender = () => canvas.getByRole("button", { name: /Shield Extender/ });
    await fireEvent.contextMenu(extender());
    await userEvent.click(canvas.getByRole("menuitem", { name: "Mutate" }));
    const window = canvas.getByRole("region", { name: "Mutate Small Shield Extender II" });
    await expect(extender()).toHaveAccessibleName("Small Abyssal Shield Extender, online");
    await expect(within(window).getByText("Fitted · Mid Slot 2")).toBeVisible();
    await expect(within(window).getAllByText("0%")).toHaveLength(within(window).getAllByRole("slider").length);

    await userEvent.click(within(window).getByRole("button", { name: "Decayed" }));
    await userEvent.click(within(window).getByRole("menuitemradio", { name: "Unstable" }));
    await expect(within(window).queryByRole("menu")).toBeNull();
    await expect(within(window).getByText("Unstable Small Shield Extender Mutaplasmid")).toBeVisible();

    const rolled = () =>
      within(window)
        .getAllByRole("slider")
        .map((slider) => slider.getAttribute("aria-valuetext"))
        .join();
    const before = rolled();
    await userEvent.click(within(window).getByRole("button", { name: "Roll" }));
    await waitFor(() => expect(rolled()).not.toBe(before));

    await userEvent.click(within(window).getByRole("button", { name: "More Rolls" }));
    await userEvent.click(within(window).getByRole("menuitem", { name: "Best Roll" }));
    const slider = (name: string) => within(window).getByRole<HTMLInputElement>("slider", { name });
    const at = (name: string, end: "min" | "max") =>
      expect(Number(slider(name).value)).toBeCloseTo(Number(slider(name)[end]));
    await waitFor(() => at("Shield Hitpoint Bonus", "max"));
    await at("CPU usage", "min");
    await expect(canvas.getByRole("region", { name: /^Mutate/ })).toBeVisible();
  },
};

/** The Import tab rolls the module like one copied from Pyfa. */
export const MutateImport: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    await fireEvent.contextMenu(canvas.getByRole("button", { name: /Shield Extender/ }));
    await userEvent.click(canvas.getByRole("menuitem", { name: "Mutate" }));
    const window = canvas.getByRole("region", { name: "Mutate Small Shield Extender II" });

    await userEvent.click(within(window).getByRole("tab", { name: "Import" }));
    await userEvent.type(
      within(window).getByRole("textbox"),
      "Small Shield Extender II{Enter}Gravid Small Shield Extender Mutaplasmid{Enter}cpu 20",
    );
    await userEvent.click(within(window).getByRole("button", { name: "Apply" }));

    await expect(within(window).getByRole("tab", { name: "Attributes" })).toHaveAttribute("aria-selected", "true");
    await expect(within(window).getByRole("button", { name: "Gravid" })).toBeVisible();
    await expect(within(window).getByRole("slider", { name: "CPU usage" })).toHaveAttribute("aria-valuetext", "20 tf");
  },
};

/** Show Info on the fit name shows the hull, with the values on the fit. */
export const ShowInfoHull: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    const name = canvas.getByRole("button", { name: "Storybook Rifter" }).closest("div")!;
    await userEvent.click(within(name).getByRole("button", { name: "Show Info" }));
    const info = canvas.getByRole("region", { name: "Info on Rifter" });
    await expect(within(info).getByText("Hull")).toBeVisible();
    await expect(within(info).getByText("Shield Capacity").closest("dt")!.nextElementSibling).toHaveAttribute(
      "data-change",
      "better",
    );
  },
};

/** Variations lists the fitted one among the others; double clicking another fits it in its place. */
export const ShowInfoVariations: Story = {
  parameters: { fit: rifter },
  play: async ({ canvas, userEvent }) => {
    within(canvas.getByRole("group", { name: "Small Shield Extender II" }))
      .getByRole("button", { name: "Show Info" })
      .focus();
    await userEvent.keyboard("{Enter}");
    const info = canvas.getByRole("region", { name: "Info on Small Shield Extender II" });
    await userEvent.click(within(info).getByRole("tab", { name: "Variations" }));
    await expect(
      within(info).getByText("Small Shield Extender II", { selector: "li span" }).closest("li"),
    ).toHaveAttribute("aria-current", "true");

    await userEvent.dblClick(within(info).getByRole("button", { name: "Caldari Navy Small Shield Extender" }));
    const swapped = canvas.getByRole("region", { name: "Info on Caldari Navy Small Shield Extender" });
    await expect(within(swapped).getByText("Fitted · Mid Slot 2")).toBeVisible();
    await expect(within(swapped).getByRole("tab", { name: "Variations" })).toHaveAttribute("aria-selected", "true");
  },
};

/** Variations refuses one the hull cannot fit, and the wheel says so. */
export const ShowInfoVariationHullCannotFit: Story = {
  parameters: {
    fit: {
      ship: { type_id: types.Rifter },
      items: [{ type_id: types["Prototype Cloaking Device I"], slot: { type: "high", index: 0 }, state: "online" }],
    },
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const wheel = within(canvas.getByRole("region", { name: "Fitting" }));
    within(canvas.getByRole("group", { name: "Prototype Cloaking Device I" }))
      .getByRole("button", { name: "Show Info" })
      .focus();
    await userEvent.keyboard("{Enter}");
    const info = canvas.getByRole("region", { name: "Info on Prototype Cloaking Device I" });
    await userEvent.click(within(info).getByRole("tab", { name: "Variations" }));

    const covertOps = within(info).getByRole("button", { name: "Covert Ops Cloaking Device II" });
    await userEvent.hover(covertOps);
    await expect(wheel.getByText("Hull cannot fit this module type")).toBeInTheDocument();
    await expect(canvasElement.querySelectorAll("[data-preview]")).toHaveLength(0);
    await userEvent.dblClick(covertOps);
    await expect(canvas.getByRole("region", { name: "Info on Prototype Cloaking Device I" })).toBeVisible();
    await expect(wheel.getByRole("button", { name: /^Prototype Cloaking Device I/ })).toBeInTheDocument();
    await userEvent.unhover(covertOps);
    await expect(wheel.queryByText("Hull cannot fit this module type")).toBeNull();
  },
};

/** Show Info works from the item browser before a hull is picked. */
export const ShowInfoWithoutHull: Story = {
  args: {
    browser: <ItemBrowser />,
    placeholder: "To start, drag a hull here from the left,\nor right-click it and pick Simulate Ship.",
  },
  parameters: { fit: null },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Modules" }));
    await userEvent.type(within(canvas.getByRole("tabpanel")).getByRole("searchbox"), "damage control ii");
    await userEvent.click(canvas.getByRole("button", { name: "Show Info on Damage Control II" }));
    const info = canvas.getByRole("region", { name: "Info on Damage Control II" });
    await expect(within(info).getByText("Not fitted")).toBeVisible();
  },
};

/** Show Info on a fitted implant or booster; double clicking a variation swaps it in. */
export const ShowInfoAugmentation: Story = {
  args: { browser: <ItemBrowser /> },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole("tab", { name: "Implants" }));
    const search = canvas.getByRole("searchbox", { name: "Search" });
    await userEvent.type(search, "ocular filter - basic");
    await dragAndDrop(
      canvas.getByRole("button", { name: "Ocular Filter - Basic" }),
      canvasElement.querySelector("[data-slot=implant-1]")!,
    );
    await userEvent.clear(search);
    await userEvent.type(search, "synth drop booster");
    await dragAndDrop(
      canvas.getByRole("button", { name: "Synth Drop Booster" }),
      canvasElement.querySelector("[data-kind=booster]")!,
    );

    const showInfo = async (name: string) => {
      within(canvas.getByRole("group", { name })).getByRole("button", { name: "Show Info" }).focus();
      await userEvent.keyboard("{Enter}");
      return canvas.getByRole("region", { name: `Info on ${name}` });
    };
    const booster = await showInfo("Synth Drop Booster");
    await expect(within(booster).getByText("Fitted · Booster Slot 2")).toBeVisible();

    const implant = await showInfo("Ocular Filter - Basic");
    await expect(within(implant).getByText("Fitted · Implant Slot 1")).toBeVisible();
    await userEvent.click(within(implant).getByRole("tab", { name: "Variations" }));
    await userEvent.dblClick(within(implant).getByRole("button", { name: "Ocular Filter - Improved" }));
    const swapped = canvas.getByRole("region", { name: "Info on Ocular Filter - Improved" });
    await expect(within(swapped).getByText("Fitted · Implant Slot 1")).toBeVisible();
  },
};
