import type { Camera } from "./camera.ts";

/** In EVE's pixels: the canvas is this wide, and the pointer works this far from its middle. */
const WIDTH = 550;
const REACH = 200;

/** Drag to rotate; turn the mouse wheel, or pinch, to zoom. */
export function addControls(
  surface: HTMLElement,
  canvas: HTMLElement,
  camera: Camera,
  onChange: () => void,
  signal: AbortSignal,
) {
  const pointers = new Map<number, PointerEvent>();

  const scale = () => WIDTH / canvas.getBoundingClientRect().width;
  const isOver = (event: MouseEvent) => {
    const { left, top, width } = canvas.getBoundingClientRect();
    const distance = Math.hypot(event.clientX - left - width / 2, event.clientY - top - width / 2);
    return distance * scale() < REACH && !(event.target as Element).closest("a, button, input, label");
  };
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY);
  };

  surface.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0 || !isOver(event)) return;
      pointers.set(event.pointerId, event);
      surface.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  surface.addEventListener(
    "pointermove",
    (event) => {
      const last = pointers.get(event.pointerId);
      if (last === undefined) return;
      const before = pointers.size === 2 ? spread() : 0;
      pointers.set(event.pointerId, event);
      if (pointers.size === 2) {
        camera.zoom((before - spread()) * scale() * 2);
      } else {
        camera.rotate((event.clientX - last.clientX) * scale(), (event.clientY - last.clientY) * scale());
      }
      onChange();
    },
    { signal },
  );
  surface.addEventListener("lostpointercapture", (event) => pointers.delete(event.pointerId), { signal });
  surface.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || !isOver(event)) return;
      event.preventDefault();
      camera.zoom(event.deltaY);
      onChange();
    },
    { signal, passive: false },
  );

  // Touch still scrolls the page up and down.
  surface.style.touchAction = "pan-y";
  signal.addEventListener("abort", () => {
    surface.style.touchAction = "";
  });
}
