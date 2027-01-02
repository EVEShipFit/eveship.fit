import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, userEvent } from "storybook/test";

import { ClipboardProvider, useClipboard, useGlobalPaste, type ClipboardAdapter } from "./Clipboard";

function ClipboardDemo({ onGlobalPaste }: { onGlobalPaste: (text: string) => void }) {
  const clipboard = useClipboard();
  const [status, setStatus] = useState("idle");

  useGlobalPaste(true, (text) => {
    setStatus(`pasted:${text}`);
    onGlobalPaste(text);
  });

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          void clipboard.writeText("hello").then(() => setStatus("written"));
        }}
      >
        Copy
      </button>
      <button
        type="button"
        onClick={() => {
          void clipboard.readText().then((text) => setStatus(`read:${text}`));
        }}
      >
        Read
      </button>
      <output>{status}</output>
    </div>
  );
}

const meta = {
  component: ClipboardDemo,
  args: { onGlobalPaste: fn() },
} satisfies Meta<typeof ClipboardDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const InjectedAdapter: Story = {
  render: (args) => {
    let listener: ((text: string) => void) | undefined;
    const adapter: ClipboardAdapter = {
      readText: async () => "injected-fit",
      writeText: async () => {},
      subscribePaste: (onPaste) => {
        listener = onPaste;
        return () => {
          listener = undefined;
        };
      },
    };
    return (
      <ClipboardProvider adapter={adapter}>
        <ClipboardDemo {...args} />
        <button type="button" onClick={() => listener?.("[Rifter, Test]")}>
          Trigger Paste
        </button>
      </ClipboardProvider>
    );
  },
  play: async ({ args, canvas }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Copy" }));
    await expect(canvas.getByRole("status")).toHaveTextContent("written");
    await userEvent.click(canvas.getByRole("button", { name: "Read" }));
    await expect(canvas.getByRole("status")).toHaveTextContent("read:injected-fit");
    await userEvent.click(canvas.getByRole("button", { name: "Trigger Paste" }));
    await expect(canvas.getByRole("status")).toHaveTextContent("pasted:[Rifter, Test]");
    await expect(args.onGlobalPaste).toHaveBeenCalledWith("[Rifter, Test]");
  },
};
