import { describe, expect, it, vi } from "vitest";

import { DropZoneRegistry, type DragModifiers, type DropZoneSpec } from "../src/primitives/DragDrop/registry";

function makeSpec(overrides: Partial<DropZoneSpec> = {}): DropZoneSpec {
  return {
    canDrop: () => true,
    onEnter: vi.fn<(modifiers: DragModifiers) => void>(),
    onRejectedEnter: vi.fn<(modifiers: DragModifiers) => void>(),
    onOver: vi.fn<(modifiers: DragModifiers) => void>(),
    onLeave: vi.fn<() => void>(),
    onDrop: vi.fn<(modifiers: DragModifiers) => void>(),
    ...overrides,
  };
}

describe("DropZoneRegistry", () => {
  it("dispatches enter, over, leave, and drop by (pageX, pageY) bounds", () => {
    const registry = new DropZoneRegistry();
    const spec = makeSpec();
    registry.register({
      id: "slot-0",
      priority: 0,
      getBounds: () => ({ x: 100, y: 100, width: 50, height: 50 }),
      getSpec: () => spec,
    });

    registry.move(10, 10, { copy: false });
    expect(spec.onEnter).not.toHaveBeenCalled();

    registry.move(120, 120, { copy: false });
    expect(spec.onEnter).toHaveBeenCalledWith({ copy: false });

    registry.move(125, 125, { copy: true });
    expect(spec.onOver).toHaveBeenCalledWith({ copy: true });

    expect(registry.drop(125, 125, { copy: true })).toBe(true);
    expect(spec.onDrop).toHaveBeenCalledWith({ copy: true });
  });

  it("prefers higher-priority overlapping drop zones (e.g. fighter tubes inside fighter bay)", () => {
    const registry = new DropZoneRegistry();
    const bay = makeSpec();
    const tube = makeSpec();
    registry.register({
      id: "fighter-bay",
      priority: 0,
      getBounds: () => ({ x: 0, y: 0, width: 300, height: 300 }),
      getSpec: () => bay,
    });
    registry.register({
      id: "fighter-tube-0",
      priority: 10,
      getBounds: () => ({ x: 20, y: 20, width: 80, height: 100 }),
      getSpec: () => tube,
    });

    registry.move(250, 250, { copy: false });
    expect(bay.onEnter).toHaveBeenCalledTimes(1);
    expect(tube.onEnter).not.toHaveBeenCalled();

    registry.move(50, 50, { copy: false });
    expect(bay.onLeave).toHaveBeenCalledTimes(1);
    expect(tube.onEnter).toHaveBeenCalledTimes(1);

    expect(registry.drop(50, 50, { copy: false })).toBe(true);
    expect(tube.onDrop).toHaveBeenCalledTimes(1);
    expect(bay.onDrop).not.toHaveBeenCalled();
  });

  it("handles copy-modifier acceptance flips and rejected hover notices", () => {
    const registry = new DropZoneRegistry();
    const spec = makeSpec({ canDrop: ({ copy }) => copy });
    registry.register({
      id: "centre",
      priority: 0,
      getBounds: () => ({ x: 0, y: 0, width: 100, height: 100 }),
      getSpec: () => spec,
    });

    registry.move(50, 50, { copy: false });
    expect(spec.onRejectedEnter).toHaveBeenCalledWith({ copy: false });
    expect(spec.onEnter).not.toHaveBeenCalled();

    // Holding copy makes the zone accept the drag.
    registry.move(50, 50, { copy: true });
    expect(spec.onEnter).toHaveBeenCalledWith({ copy: true });

    // Releasing copy clears the preview via onLeave and rejects the drop.
    registry.move(50, 50, { copy: false });
    expect(spec.onLeave).toHaveBeenCalledTimes(1);
    expect(registry.drop(50, 50, { copy: false })).toBe(false);
    expect(spec.onDrop).not.toHaveBeenCalled();
  });

  it("supports custom polar/non-rectangular contains hit testers and cancel()", () => {
    const registry = new DropZoneRegistry();
    const spec = makeSpec();
    const unregister = registry.register({
      id: "wheel-centre",
      priority: 0,
      contains: (x, y) => Math.hypot(x - 200, y - 200) <= 50,
      getSpec: () => spec,
    });

    // Inside bounding square (150..250) but outside radius 50 corner.
    registry.move(155, 155, { copy: false });
    expect(spec.onEnter).not.toHaveBeenCalled();

    registry.move(210, 210, { copy: false });
    expect(spec.onEnter).toHaveBeenCalledTimes(1);

    registry.cancel();
    expect(spec.onLeave).toHaveBeenCalledTimes(1);

    unregister();
    expect(registry.hitTest(210, 210)).toBeUndefined();
  });
});
