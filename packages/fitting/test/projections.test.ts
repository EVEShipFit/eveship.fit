import { beforeAll, describe, expect, test, vi } from "vitest";

import {
  Engine,
  beaconSourceId,
  describeBeaconProjection,
  type DogmaBackend,
  type FitStore,
  type ItemResult,
} from "../src/index.js";
import { testEngine, typeIdOf } from "./engine.js";

const CLASS_1_PULSAR = 30844;
const CLASS_1_RED_GIANT = 30848;
const ELECTRICAL_TIER_2 = 47382;
const ELECTRICAL_TIER_3 = 47383;
const METALIMINAL_ELECTRICAL_STRONG = 56057;
const LARGE_BIOLUMINESCENCE_CLOUD = 47441;

let engine: Engine;
beforeAll(async () => {
  engine = await testEngine();
});

function rifter(): FitStore {
  return engine.createFit({ ship: typeIdOf(engine, "Rifter") });
}

function emptyItem(): ItemResult {
  return {
    attributes: new Map(),
    state: "active",
    max_state: "active",
    charge: undefined,
  };
}

describe("beacons and incoming projections", () => {
  test("adding, toggling, and removing a wormhole beacon updates stats and participates in undo/redo", () => {
    const store = rifter();
    const baseShield = store.getSnapshot().stats.ship.get("shieldCapacity")!;
    const baseSig = store.getSnapshot().stats.ship.get("signatureRadius")!;

    const id = store.addBeacon(CLASS_1_PULSAR);
    expect(id).toBe(beaconSourceId(CLASS_1_PULSAR));
    expect(store.getSnapshot().incoming).toEqual([{ kind: "beacon", id, typeId: CLASS_1_PULSAR, online: true }]);
    expect(store.getSnapshot().stats.ship.get("shieldCapacity")).toBeCloseTo(baseShield * 1.3, 4);
    expect(store.getSnapshot().stats.ship.get("signatureRadius")).toBeCloseTo(baseSig * 1.3, 4);

    // Re-adding an already-online beacon is a no-op (never duplicates or removes).
    const beforeReAdd = store.getSnapshot();
    store.addBeacon(CLASS_1_PULSAR);
    expect(store.getSnapshot()).toBe(beforeReAdd);

    // Taking the beacon offline removes its effects while keeping it listed.
    store.setIncomingOnline(id!, false);
    expect(store.getSnapshot().incoming).toEqual([{ kind: "beacon", id, typeId: CLASS_1_PULSAR, online: false }]);
    expect(store.getSnapshot().stats.ship.get("shieldCapacity")).toBeCloseTo(baseShield, 4);
    expect(store.getSnapshot().stats.activeEffects[0]?.rows.length).toBeGreaterThan(0);

    // Re-adding an offline beacon brings it back online.
    store.addBeacon(CLASS_1_PULSAR);
    expect(store.getSnapshot().incoming[0]?.online).toBe(true);
    expect(store.getSnapshot().stats.ship.get("shieldCapacity")).toBeCloseTo(baseShield * 1.3, 4);

    // Removing the beacon returns to the initial empty history entry (deduplication), so redo restores it.
    store.removeIncoming(id!);
    expect(store.getSnapshot().incoming).toEqual([]);
    expect(store.getSnapshot().stats.ship.get("shieldCapacity")).toBeCloseTo(baseShield, 4);

    store.redo();
    expect(store.getSnapshot().incoming).toEqual([{ kind: "beacon", id, typeId: CLASS_1_PULSAR, online: true }]);
    expect(store.getSnapshot().stats.ship.get("shieldCapacity")).toBeCloseTo(baseShield * 1.3, 4);

    // Adding a second beacon creates a distinct history step that undo/redo steps through.
    store.addBeacon(ELECTRICAL_TIER_3);
    expect(store.getSnapshot().incoming).toHaveLength(2);
    store.undo();
    expect(store.getSnapshot().incoming).toHaveLength(1);
    store.redo();
    expect(store.getSnapshot().incoming).toHaveLength(2);
  });

  test("FitStore.preview previews both applying a beacon and toggling it offline", () => {
    const store = rifter();
    const baseShield = store.getSnapshot().stats.ship.get("shieldCapacity")!;

    const applyPreview = store.preview((draft) => void draft.addBeacon(CLASS_1_PULSAR));
    expect(applyPreview.before.stats.ship.get("shieldCapacity")).toBeCloseTo(baseShield, 4);
    expect(applyPreview.after.stats.ship.get("shieldCapacity")).toBeCloseTo(baseShield * 1.3, 4);
    expect(applyPreview.after.stats.activeEffects).toHaveLength(1);
    expect(store.getSnapshot().incoming).toEqual([]);

    const id = store.addBeacon(CLASS_1_PULSAR)!;
    const offlinePreview = store.preview((draft) => draft.setIncomingOnline(id, false));
    expect(offlinePreview.before.stats.ship.get("shieldCapacity")).toBeCloseTo(baseShield * 1.3, 4);
    expect(offlinePreview.after.stats.ship.get("shieldCapacity")).toBeCloseTo(baseShield, 4);
    expect(offlinePreview.after.incoming[0]?.online).toBe(false);
    expect(store.getSnapshot().incoming[0]?.online).toBe(true);
  });

  test("competing abyssal weather beacons attribute landed vs overridden buffs accurately", () => {
    const store = rifter();
    store.addBeacon(ELECTRICAL_TIER_2);
    store.addBeacon(ELECTRICAL_TIER_3);

    const { activeEffects, appliedBuffs } = store.getSnapshot().stats;
    expect(activeEffects).toHaveLength(2);
    expect(appliedBuffs.map((buff) => [buff.id, buff.value])).toEqual([
      [90, 70],
      [92, -50],
    ]);

    const tier2 = activeEffects[0]!;
    const tier3 = activeEffects[1]!;
    expect(tier2.name).toBe("Electrical Weather (Tier 2)");
    expect(tier3.name).toBe("Electrical Weather (Tier 3)");

    // Buff 90 (EM resistance penalty): Tier 3 (+70 -> -70%) beats Tier 2 (+50 -> -50%).
    const tier2Em = tier2.rows.find((row) => row.buffId === 90)!;
    const tier3Em = tier3.rows.find((row) => row.buffId === 90)!;
    expect(tier2Em).toMatchObject({ valueText: "-50%", polarity: "bad", overridden: true, overriddenBy: tier3.name });
    expect(tier3Em).toMatchObject({ valueText: "-70%", polarity: "bad", overridden: false });

    // Buff 92 (Capacitor Recharge bonus -50%): tie goes to the first source (Tier 2).
    const tier2Cap = tier2.rows.find((row) => row.buffId === 92)!;
    const tier3Cap = tier3.rows.find((row) => row.buffId === 92)!;
    expect(tier2Cap).toMatchObject({ valueText: "-50%", polarity: "good", overridden: false });
    expect(tier3Cap).toMatchObject({ valueText: "-50%", polarity: "good", overridden: true, overriddenBy: tier2.name });
  });

  test("effect-based beacons group resistances and repeated overload modifiers cleanly", () => {
    const pulsarRows = describeBeaconProjection(engine.sde, engine.beacon(CLASS_1_PULSAR));
    expect(pulsarRows.find((row) => row.label === "Armor Resistances")).toMatchObject({
      valueText: "-15%",
      polarity: "bad",
    });
    expect(pulsarRows.find((row) => row.label === "Shield Capacity")).toMatchObject({
      valueText: "+30%",
      polarity: "good",
    });
    expect(pulsarRows.find((row) => row.label === "Signature Radius")).toMatchObject({
      valueText: "+30%",
      polarity: "bad",
    });

    // Red Giant has 11 separate overload effects that collapse into one concise row.
    const redGiantRows = describeBeaconProjection(engine.sde, engine.beacon(CLASS_1_RED_GIANT));
    const overloadRows = redGiantRows.filter((row) => row.label === "Overload Bonus");
    expect(overloadRows).toHaveLength(1);
    expect(overloadRows[0]!.affectedAttributes.length).toBeGreaterThan(5);

    // Metaliminal Electrical Storm includes disallowCloaking flag and EM resistance penalty.
    const stormRows = describeBeaconProjection(engine.sde, engine.beacon(METALIMINAL_ELECTRICAL_STRONG));
    expect(stormRows.find((row) => row.label === "Disallow Cloaking")).toMatchObject({
      valueText: "Yes",
      polarity: "bad",
    });
    expect(stormRows.find((row) => row.label === "Capacitor Recharge time")).toMatchObject({
      valueText: "-25%",
      polarity: "good",
    });

    // Bioluminescence Cloud bloats signature radius (+300%, bad).
    const cloudRows = describeBeaconProjection(engine.sde, engine.beacon(LARGE_BIOLUMINESCENCE_CLOUD));
    expect(cloudRows).toEqual([
      expect.objectContaining({
        buffId: 79,
        valueText: "+300%",
        polarity: "bad",
        overridden: false,
      }),
    ]);
  });

  test("consumes native AppliedBuff.from from dogma-engine PR #319 when provided by backend", () => {
    const chargeId = typeIdOf(engine, "Shield Harmonizing Charge");
    const burstId = typeIdOf(engine, "Shield Command Burst II");

    const backend = {
      calculate: vi.fn<DogmaBackend["calculate"]>((fit) => ({
        ship: emptyItem(),
        items: fit.items.map(() => emptyItem()),
        character: emptyItem(),
        // Simulated PR #319 AppliedBuff entries with explicit `from` attribution.
        buffs: [
          { id: 90, value: 70, from: { type: "incoming_buff", index: 2 } },
          { id: 92, value: -50, from: { type: "charge", index: 0 } },
        ] as unknown as ReturnType<DogmaBackend["calculate"]>["buffs"],
        violations: [],
      })),
      beacon: vi.fn<DogmaBackend["beacon"]>((typeId) => engine.beacon(typeId)),
      importFit: vi.fn<DogmaBackend["importFit"]>(),
      saveEft: vi.fn<DogmaBackend["saveEft"]>(),
      saveEsf: vi.fn<DogmaBackend["saveEsf"]>(),
      loadDna: vi.fn<DogmaBackend["loadDna"]>(),
      loadEsiFitting: vi.fn<DogmaBackend["loadEsiFitting"]>(),
      saveEsiFitting: vi.fn<DogmaBackend["saveEsiFitting"]>(),
      loadEsiKillmail: vi.fn<DogmaBackend["loadEsiKillmail"]>(),
      loadLink: vi.fn<DogmaBackend["loadLink"]>(),
      saveEsfLink: vi.fn<DogmaBackend["saveEsfLink"]>(),
      postLoad: vi.fn<DogmaBackend["postLoad"]>(),
    } satisfies DogmaBackend;

    const mockEngine = new Engine(engine.sde, backend);
    const store = mockEngine.createFit({
      ship: { type_id: typeIdOf(engine, "Claymore") },
      items: [{ type_id: burstId, slot: { type: "high", index: 0 }, state: "active", charge: { type_id: chargeId } }],
    });
    store.addBeacon(ELECTRICAL_TIER_2);
    store.addBeacon(ELECTRICAL_TIER_3);

    const { appliedBuffs, activeEffects } = store.getSnapshot().stats;
    expect(appliedBuffs).toEqual([
      { id: 90, value: 70, from: { type: "incoming_buff", index: 2 } },
      { id: 92, value: -50, from: { type: "charge", index: 0 } },
    ]);

    // Buff 90 won by Tier 3 (index 2); Tier 2's buff 90 is overridden by Tier 3.
    expect(activeEffects[0]!.rows.find((row) => row.buffId === 90)).toMatchObject({
      overridden: true,
      overriddenBy: "Electrical Weather (Tier 3)",
    });
    expect(activeEffects[1]!.rows.find((row) => row.buffId === 90)).toMatchObject({ overridden: false });

    // Buff 92 was attributed to the ship's own charge (index 0), so the beacon row shows overridden by the charge!
    const tier2Cap = activeEffects[0]!.rows.find((row) => row.buffId === 92)!;
    expect(tier2Cap.overridden).toBe(true);
    expect(tier2Cap.overriddenBy).toBe("Shield Harmonizing Charge");
  });
});
