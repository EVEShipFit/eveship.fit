import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fireEvent, fn } from "storybook/test";

import { Slider, type SliderProps } from "./Slider";

const meta = {
  component: Slider,
  args: {
    label: "Shield Bonus",
    min: 80,
    max: 140,
    value: 100,
    base: 100,
    highIsGood: true,
    valueText: "100 HP",
    onChange: fn(),
    onFinish: fn(),
  },
  decorators: [
    (Story) => (
      <div style={{ width: 200 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Slider>;

export default meta;
type Story = StoryObj<typeof meta>;

function ControlledSlider(args: SliderProps) {
  const [value, setValue] = useState(args.value);
  return (
    <Slider
      {...args}
      value={value}
      valueText={`${Math.round(value)} HP`}
      onChange={(next) => {
        setValue(next);
        args.onChange(next);
      }}
    />
  );
}

export const HighIsGood: Story = {
  render: (args) => <ControlledSlider {...args} />,
  play: async ({ args, canvas }) => {
    const input = canvas.getByRole("slider", { name: "Shield Bonus" });
    await expect(input).toHaveValue("100");
    await expect(input).toHaveAttribute("aria-valuetext", "100 HP");
    await fireEvent.change(input, { target: { value: "125" } });
    await expect(args.onChange).toHaveBeenCalledWith(125);
    await expect(input).toHaveAttribute("aria-valuetext", "125 HP");
    await fireEvent.pointerUp(input);
    await expect(args.onFinish).toHaveBeenCalled();
  },
};

export const LowIsGood: Story = {
  args: {
    label: "CPU usage",
    min: 10,
    max: 30,
    value: 20,
    base: 20,
    highIsGood: false,
    valueText: "20 tf",
  },
  play: async ({ canvas }) => {
    const input = canvas.getByRole("slider", { name: "CPU usage" });
    await expect(input).toHaveValue("20");
    await expect(input.parentElement).not.toHaveAttribute("data-high-is-good");
  },
};
