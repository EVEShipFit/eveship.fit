import type { View } from "./renderer.ts";

/** How fast each follows what it moves to, per second. */
const SPEED = { yaw: 5, pitch: 5, zoom: 10 };
const DONE = 0.0001;

/** The distance goes up steeply with the zoom. */
const ZOOM_POWER = 9;
const MIN_ZOOM = 0.5;
const MIN_PITCH = 0.05;

/** EVE's camera around a hull that reaches this far, in metres. */
export class Camera {
  readonly #min: number;
  readonly #max: number;
  readonly #target = { yaw: 0.2 * Math.PI, pitch: Math.PI / 2 - 0.5, zoom: 1 };
  /** It flies in from here. */
  readonly #current = { yaw: 0.1 * Math.PI, pitch: Math.PI / 2 - 0.3, zoom: 1 };

  constructor(reach: number) {
    this.#min = reach + 1;
    this.#max = (2 * reach) / Math.tan(0.5);
    this.#target.zoom = (this.#min / (this.#max - this.#min)) ** (1 / ZOOM_POWER);
  }

  get view(): View {
    const { yaw, pitch, zoom } = this.#current;
    return { yaw, pitch, distance: this.#min + zoom ** ZOOM_POWER * (this.#max - this.#min) };
  }

  /** By how far the pointer moved, in EVE's pixels. */
  rotate(x: number, y: number) {
    this.#target.yaw -= x * 0.02;
    this.#target.pitch = Math.min(Math.PI - MIN_PITCH, Math.max(MIN_PITCH, this.#target.pitch - y * 0.01));
  }

  /** Away from the hull, by how far the mouse wheel turned. */
  zoom(amount: number) {
    this.#target.zoom = Math.min(1, Math.max(MIN_ZOOM, this.#target.zoom + amount * 0.0003));
  }

  /** Moves on by some seconds; false once it is where it should be. */
  move(seconds: number): boolean {
    let moving = false;
    for (const key of ["yaw", "pitch", "zoom"] as const) {
      const left = this.#target[key] - this.#current[key];
      this.#current[key] += left * Math.min(1, SPEED[key] * seconds);
      moving ||= Math.abs(left) > DONE;
    }
    return moving;
  }
}
