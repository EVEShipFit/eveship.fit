import {
  describeBeaconProjection,
  type ActiveEffectSource,
  type AppliedBuff,
  type EffectModifierRow,
} from "@eveshipfit/fitting";
import { useMemo } from "react";

import { useFitStore, useShownSnapshot } from "./fit.js";
import { useEngine, useSde } from "./sde.js";

const NO_ROWS: readonly EffectModifierRow[] = [];

export interface IncomingEffectsControls {
  /** Per-source active effects from the shown snapshot (follows hover previews). */
  readonly effects: readonly ActiveEffectSource[];
  /** The buffs applied to the shown snapshot, with their winning source. */
  readonly appliedBuffs: readonly AppliedBuff[];
  readonly addBeacon: (typeId: number) => string | undefined;
  readonly setOnline: (id: string, online: boolean) => void;
  readonly remove: (id: string) => void;
}

/** Incoming projection sources and their resolved modifier rows, following hover previews. */
export function useIncomingEffects(): IncomingEffectsControls {
  const store = useFitStore();
  const { stats } = useShownSnapshot();

  return {
    effects: stats.activeEffects,
    appliedBuffs: stats.appliedBuffs,
    addBeacon: (typeId) => store.addBeacon(typeId),
    setOnline: (id, online) => store.setIncomingOnline(id, online),
    remove: (id) => store.removeIncoming(id),
  };
}

/** Concise modifier rows for a beacon type, e.g. for catalog hover tooltips. */
export function useBeaconEffects(typeId: number | undefined): readonly EffectModifierRow[] {
  const engine = useEngine();
  const sde = useSde();
  return useMemo(() => {
    if (typeId === undefined) return NO_ROWS;
    return describeBeaconProjection(sde, engine.beacon(typeId));
  }, [engine, sde, typeId]);
}
