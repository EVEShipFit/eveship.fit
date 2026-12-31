// @vitest-environment jsdom
import type { Engine, Fit } from "@eveshipfit/fitting";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, expect, test } from "vitest";

import {
  EveShipFitProvider,
  useBrowse,
  useDrag,
  useFit,
  useMutate,
  usePreview,
  useShowInfo,
  useSlotActions,
  useSlots,
} from "../src/index.js";
import { testEngine } from "./files.js";

const types = {
  Rifter: 587,
  Astrahus: 35832,
  "200mm AutoCannon II": 2889,
  "Hail S": 12608,
  "Damage Control II": 2048,
  "1MN Afterburner II": 438,
  "Standup Cloning Center I": 35894,
};

let engine: Engine;
beforeAll(async () => {
  engine = await testEngine();
});

function render<T>(hook: () => T, fit?: Fit) {
  const store = engine.createFit(fit ?? { ship: { type_id: types.Rifter }, items: [] });
  return renderHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <EveShipFitProvider engine={engine} fit={store}>
        {children}
      </EveShipFitProvider>
    ),
  });
}

test("empty slot actions browse, validate drops, preview, and accept drops", () => {
  const { result } = render(() => {
    const slots = useSlots("high");
    return {
      actions: useSlotActions("high", 0, slots[0], true),
      browse: useBrowse(),
      drag: useDrag(),
      preview: usePreview(),
      fit: useFit(),
    };
  });

  expect(result.current.actions.empty).toBe(true);
  expect(result.current.actions.label).toBe("Empty High Slot");
  expect(result.current.actions.cycleState).toBeUndefined();
  expect(result.current.actions.unfit).toBeUndefined();
  expect(result.current.actions.loadCharge).toBeUndefined();

  expect(result.current.actions.canAccept({ type: "type", typeId: types["200mm AutoCannon II"] })).toBe(true);
  expect(result.current.actions.canAccept({ type: "type", typeId: types["Damage Control II"] })).toBe(false);
  expect(result.current.actions.canAccept({ type: "hull", typeId: types.Rifter })).toBe(false);

  act(() => result.current.actions.browse());
  expect(result.current.browse.request?.target).toBe("high");

  const dragged = { type: "type", typeId: types["200mm AutoCannon II"] } as const;
  act(() => result.current.drag.start(dragged));
  act(() => result.current.actions.previewDrop(dragged));
  expect(result.current.preview.preview?.after.fit.items).toHaveLength(1);

  act(() => result.current.actions.clearPreview());
  expect(result.current.preview.preview).toBeUndefined();

  let accepted = false;
  act(() => {
    accepted = result.current.actions.drop(dragged);
  });
  expect(accepted).toBe(true);
  expect(result.current.fit.items).toHaveLength(1);
  expect(result.current.fit.items[0]?.type_id).toBe(types["200mm AutoCannon II"]);
  expect(result.current.drag.dragging).toBeUndefined();
});

test("fitted module actions cycle state, toggle power, load/unload charges, show info, move to cargo, and unfit", () => {
  const { result } = render(
    () => {
      const slots = useSlots("high");
      return {
        slot0: useSlotActions("high", 0, slots[0], true),
        slot1: useSlotActions("high", 1, slots[1], true),
        info: useShowInfo(),
        fit: useFit(),
      };
    },
    {
      ship: { type_id: types.Rifter },
      items: [{ type_id: types["200mm AutoCannon II"], slot: { type: "high", index: 0 }, state: "active" }],
    },
  );

  expect(result.current.slot0.empty).toBe(false);
  expect(result.current.slot0.label).toBe("200mm AutoCannon II, active");
  expect(result.current.slot0.chargeable).toBe(true);
  expect(result.current.slot0.activatable).toBe(true);
  expect(result.current.slot0.removeCharge).toBeUndefined();

  // Load and unload a charge
  act(() => result.current.slot0.loadCharge?.(types["Hail S"]));
  expect(result.current.slot0.chargeTypeId).toBe(types["Hail S"]);
  expect(result.current.slot0.removeCharge).toBeDefined();

  // Show module and charge info with platform-agnostic anchors
  const anchor = { element: { id: "slot-0" }, side: "right" as const };
  act(() => result.current.slot0.showInfo?.(anchor));
  expect(result.current.info.shown).toEqual({
    target: { typeId: types["200mm AutoCannon II"], ref: 0 },
    anchor,
  });

  act(() => result.current.slot0.showChargeInfo?.(anchor));
  expect(result.current.info.shown).toEqual({
    target: { typeId: types["Hail S"], ref: 0 },
    anchor,
  });

  act(() => result.current.slot0.removeCharge?.());
  expect(result.current.slot0.chargeTypeId).toBeUndefined();

  // Cycle state and toggle power
  act(() => result.current.slot0.cycleState?.(false));
  expect(result.current.fit.items[0]?.state).toBe("overload");

  act(() => result.current.slot0.togglePower?.());
  expect(result.current.fit.items[0]?.state).toBe("offline");

  act(() => result.current.slot0.togglePower?.());
  expect(result.current.fit.items[0]?.state).toBe("online");

  // Copy item to another high slot via drop
  act(() => {
    result.current.slot1.drop({ type: "item", ref: 0 }, true);
  });
  expect(result.current.fit.items).toHaveLength(2);

  // Move copy to cargo, then unfit original
  act(() => result.current.slot1.moveToCargo?.());
  expect(result.current.fit.items.some((item) => item.slot.type === "cargo")).toBe(true);

  act(() => result.current.slot0.unfit?.());
  expect(result.current.fit.items.every((item) => item.slot.type !== "high")).toBe(true);
});

test("fitted mutable module can roll and remove a mutation, while service modules cannot move to cargo", () => {
  const { result } = render(
    () => {
      const mediums = useSlots("medium");
      return {
        med: useSlotActions("medium", 0, mediums[0], true),
        mutate: useMutate(),
        fit: useFit(),
      };
    },
    {
      ship: { type_id: types.Rifter },
      items: [{ type_id: types["1MN Afterburner II"], slot: { type: "medium", index: 0 }, state: "active" }],
    },
  );

  expect(result.current.med.mutable).toBe(true);
  expect(result.current.med.mutated).toBe(false);
  expect(result.current.med.removeMutation).toBeUndefined();

  const anchor = { element: "med-0", side: "left" as const };
  act(() => result.current.med.mutate?.(anchor));
  expect(result.current.med.mutated).toBe(true);
  expect(result.current.mutate.shown).toEqual({ slot: { type: "medium", index: 0 }, anchor });

  act(() => result.current.med.removeMutation?.());
  expect(result.current.med.mutated).toBe(false);

  const service = render(
    () => {
      const services = useSlots("service");
      return useSlotActions("service", 0, services[0], true);
    },
    {
      ship: { type_id: types.Astrahus },
      items: [{ type_id: types["Standup Cloning Center I"], slot: { type: "service", index: 0 }, state: "online" }],
    },
  );
  expect(service.result.current.moveToCargo).toBeUndefined();
});
