import { expect, fireEvent, waitFor } from "storybook/test";

/** A drop target refuses by not cancelling `dragover`. */
export async function refuses(from: Element, to: Element) {
  const dataTransfer = new DataTransfer();
  await fireEvent.dragStart(from, { dataTransfer });
  await expect(await fireEvent.dragOver(to, { dataTransfer })).toBe(true);
  await fireEvent.dragEnd(from, { dataTransfer });
}

/** Storybook's `userEvent` cannot drag, so the events are fired as a browser would. */
export async function dragAndDrop(from: Element, to: Element) {
  const dataTransfer = new DataTransfer();
  await fireEvent.dragStart(from, { dataTransfer });
  await fireEvent.dragEnter(to, { dataTransfer });
  await waitFor(async () => expect(await fireEvent.dragOver(to, { dataTransfer })).toBe(false));
  await fireEvent.drop(to, { dataTransfer });
  await fireEvent.dragEnd(from, { dataTransfer });
}
