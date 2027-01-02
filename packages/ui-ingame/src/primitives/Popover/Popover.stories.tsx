import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, waitFor } from "storybook/test";

import { AnchoredPopover, keepPopoverOpenProps, Popover, usePopover } from "./Popover";

function DropdownDemo() {
  const popover = usePopover();
  const [picked, setPicked] = useState("None");

  return (
    <div>
      <button type="button" {...popover.triggerProps} {...popover.anchorProps} data-open={popover.isOpen || undefined}>
        Pick: {picked}
      </button>
      <Popover controller={popover} role="menu">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setPicked("Alpha");
            popover.close();
          }}
        >
          Alpha
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setPicked("Beta");
            popover.close();
          }}
        >
          Beta
        </button>
      </Popover>
    </div>
  );
}

function ManualGroupDemo() {
  const first = usePopover();
  const second = usePopover();

  return (
    <div>
      <button type="button" {...first.triggerProps} {...first.anchorProps}>
        First Bay
      </button>
      <Popover controller={first} manual group="demo-bay">
        <span>First contents</span>
      </Popover>
      <button type="button" {...second.triggerProps} {...second.anchorProps}>
        Second Bay
      </button>
      <Popover controller={second} manual group="demo-bay">
        <span>Second contents</span>
      </Popover>
      <div {...keepPopoverOpenProps}>
        <button type="button">Keep Open Area</button>
      </div>
      <button type="button">Outside Area</button>
    </div>
  );
}

function AnchoredDemo() {
  const [anchor, setAnchor] = useState<HTMLElement>();
  const [showTrigger, setShowTrigger] = useState(true);

  return (
    <div>
      {showTrigger && (
        <button type="button" onClick={(event) => setAnchor(event.currentTarget)}>
          Open Card
        </button>
      )}
      <button type="button" onClick={() => setShowTrigger(false)}>
        Remove Anchor
      </button>
      {anchor !== undefined && (
        <AnchoredPopover
          anchor={{ element: anchor, side: "right" }}
          label="Detail Card"
          onClose={() => setAnchor(undefined)}
        >
          <span>Card content</span>
          <button type="button" onClick={() => setAnchor(undefined)}>
            Close
          </button>
        </AnchoredPopover>
      )}
    </div>
  );
}

const meta = {
  component: DropdownDemo,
} satisfies Meta<typeof DropdownDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Dropdown: Story = {
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "Pick: None" });
    await userEvent.click(trigger);
    await expect(trigger).toHaveAttribute("data-open", "true");
    await expect(canvas.getByRole("menuitem", { name: "Alpha" })).toBeVisible();
    await userEvent.click(canvas.getByRole("menuitem", { name: "Alpha" }));
    await expect(canvas.getByRole("button", { name: "Pick: Alpha" })).not.toHaveAttribute("data-open");
  },
};

export const ManualExclusiveGroup: Story = {
  render: () => <ManualGroupDemo />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "First Bay" }));
    await expect(canvas.getByText("First contents")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Keep Open Area" }));
    await expect(canvas.getByText("First contents")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Second Bay" }));
    await expect(canvas.getByText("Second contents")).toBeVisible();
    await expect(canvas.getByText("First contents")).not.toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Outside Area" }));
    await expect(canvas.getByText("Second contents")).not.toBeVisible();
  },
};

export const AnchoredCard: Story = {
  render: () => <AnchoredDemo />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Open Card" }));
    await expect(canvas.getByRole("region", { name: "Detail Card" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Close" }));
    await expect(canvas.queryByRole("region", { name: "Detail Card" })).toBeNull();

    await userEvent.click(canvas.getByRole("button", { name: "Open Card" }));
    await expect(canvas.getByRole("region", { name: "Detail Card" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Remove Anchor" }));
    await waitFor(() => expect(canvas.queryByRole("region", { name: "Detail Card" })).toBeNull());
  },
};
