import type { Engine, FitStore } from "@eveshipfit/fitting";

/**
 * Has an empty low slot, an empty high slot next to a gun, and what can be mutated on the wheel and in the cargo; the
 * guides look for these by name.
 */
const EXAMPLE = `[Rifter, Example Rifter]
Damage Control II
Gyrostabilizer II
Small Armor Repairer II

1MN Afterburner II
Warp Scrambler II
Stasis Webifier I

200mm AutoCannon II, Republic Fleet EMP S
200mm AutoCannon II, Republic Fleet EMP S

Small Projectile Burst Aerator I


Stasis Webifier II x1
Nanite Repair Paste x30`;

/** The fit that the tour is about, in a store of its own: the user's fit is not touched. */
export interface ExampleFit {
  readonly store: FitStore;
  /** Takes back what was done to it. */
  readonly reset: () => void;
}

export function createExampleFit(engine: Engine): ExampleFit {
  const fit = engine.loadText(EXAMPLE);
  const store = engine.createFit();
  const reset = () => {
    store.replace({ ...fit, items: [] });
    store.clearHistory();
    // Some steps, for the guide about the history.
    const racks: string[] = [];
    for (const rack of ["high", "medium", "low"]) {
      racks.push(rack);
      store.replace({ ...fit, items: fit.items.filter((item) => racks.includes(item.slot.type)) });
    }
    store.replace(fit);
  };
  reset();
  return { store, reset };
}
