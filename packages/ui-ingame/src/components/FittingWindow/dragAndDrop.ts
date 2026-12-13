import { expect, fireEvent, waitFor } from "storybook/test";

/** A drop target refuses by not cancelling `dragover`. */
export async function refuses(from: Element, to: Element) {
  const dataTransfer = new DataTransfer();
  await fireEvent.dragStart(from, { dataTransfer });
  await expect(await fireEvent.dragOver(to, { dataTransfer })).toBe(true);
  await fireEvent.dragEnd(from, { dataTransfer });
}

/**
 * Storybook's `userEvent` cannot drag, so the events are fired as a browser would;
 * with `copy`, the copy key is held (Ctrl, or ⌥ on a Mac).
 */
export async function dragAndDrop(from: Element, to: Element, { copy = false } = {}) {
  const dataTransfer = new DataTransfer();
  const keys = { ctrlKey: copy, altKey: copy };
  await fireEvent.dragStart(from, { dataTransfer });
  await fireEvent.dragEnter(to, { dataTransfer, ...keys });
  await waitFor(async () => expect(await fireEvent.dragOver(to, { dataTransfer, ...keys })).toBe(false));
  await fireEvent.drop(to, { dataTransfer, ...keys });
  await fireEvent.dragEnd(from, { dataTransfer });
}
