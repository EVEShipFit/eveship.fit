// @vitest-environment jsdom
import type { Engine } from "@eveshipfit/fitting";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, describe, expect, test } from "vitest";

import {
  EveShipFitProvider,
  useAttribute,
  useBeaconEffects,
  useBeaconTree,
  useBuff,
  useIncomingEffects,
  usePreview,
} from "../src/index.js";
import { testEngine } from "./files.js";

const CLASS_1_PULSAR = 30844;
const ELECTRICAL_TIER_2 = 47382;
const ELECTRICAL_TIER_3 = 47383;

let engine: Engine;
beforeAll(async () => {
  engine = await testEngine();
});

function wrapper({ children }: { children: ReactNode }) {
  return <EveShipFitProvider engine={engine}>{children}</EveShipFitProvider>;
}

describe("beacon & projection hooks", () => {
  test("useBuff and useBeaconTree expose SDE metadata and filter cleanly", () => {
    const { result } = renderHook(
      () => ({
        buff: useBuff(90),
        all: useBeaconTree(),
        filtered: useBeaconTree((beacon) => beacon.label.toLowerCase().includes("pulsar")),
      }),
      { wrapper },
    );

    expect(result.current.buff?.id).toBe(90);
    expect(result.current.all.map((node) => node.name)).toContain("Wormholes");
    expect(result.current.filtered).toHaveLength(1);
    expect(result.current.filtered[0]!.name).toBe("Wormholes");
    expect(result.current.filtered[0]!.children).toHaveLength(1);
    expect(result.current.filtered[0]!.children[0]!.name).toBe("Pulsar");
  });

  test("useBeaconEffects summarizes beacon modifiers for tooltips", () => {
    const { result } = renderHook(() => useBeaconEffects(CLASS_1_PULSAR), { wrapper });
    expect(result.current.some((row) => row.label === "Shield Capacity" && row.valueText === "+30%")).toBe(true);
    expect(result.current.some((row) => row.label === "Armor Resistances" && row.valueText === "-15%")).toBe(true);
  });

  test("useIncomingEffects supports applying, toggling, removing, and hover previews", () => {
    const { result } = renderHook(
      () => ({
        incoming: useIncomingEffects(),
        preview: usePreview(),
        shield: useAttribute("shieldCapacity"),
      }),
      { wrapper },
    );

    const baseShield = result.current.shield.value!;
    expect(result.current.incoming.effects).toHaveLength(0);

    // Preview applying a pulsar beacon updates both activeEffects and ship stats.
    act(() => result.current.preview.show((draft) => void draft.addBeacon(CLASS_1_PULSAR)));
    expect(result.current.incoming.effects).toHaveLength(1);
    expect(result.current.shield.value).toBeCloseTo(baseShield * 1.3, 4);
    expect(result.current.shield.change).toBe("better");

    act(() => result.current.preview.clear());
    expect(result.current.incoming.effects).toHaveLength(0);
    expect(result.current.shield.value).toBeCloseTo(baseShield, 4);

    // Apply two competing Abyssal weathers and verify override resolution.
    act(() => {
      result.current.incoming.addBeacon(ELECTRICAL_TIER_2);
      result.current.incoming.addBeacon(ELECTRICAL_TIER_3);
    });
    expect(result.current.incoming.effects).toHaveLength(2);
    const tier2Id = result.current.incoming.effects[0]!.source.id;
    expect(result.current.incoming.effects[0]!.rows.find((row) => row.buffId === 90)?.overridden).toBe(true);

    // Preview toggling Tier 3 offline makes Tier 2's EM penalty active (not overridden).
    const tier3Id = result.current.incoming.effects[1]!.source.id;
    act(() => result.current.preview.show((draft) => draft.setIncomingOnline(tier3Id, false)));
    expect(result.current.incoming.effects[1]!.source.online).toBe(false);
    expect(result.current.incoming.effects[0]!.rows.find((row) => row.buffId === 90)?.overridden).toBe(false);

    act(() => {
      result.current.preview.clear();
      result.current.incoming.remove(tier2Id);
      result.current.incoming.remove(tier3Id);
    });
    expect(result.current.incoming.effects).toHaveLength(0);
  });
});
