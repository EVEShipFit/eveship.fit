import type { Slot } from "@eveshipfit/dogma-engine";

export type {
  Calculation,
  Character,
  DamageProfile,
  DogmaError,
  EsiFitting,
  EsiFittingItem,
  EsiKillmail,
  EsiKillmailItem,
  EsiKillmailVictim,
  Fit,
  FitFormat,
  FitItem,
  ImportedFit,
  ItemResult,
  Options as CalculateOptions,
  ProjectedBuff,
  ProjectedEffect,
  Projection,
  Rule,
  Slot,
  SourceRef,
  State,
  Violation,
} from "@eveshipfit/dogma-engine";

/** Where an applied buff came from; matches `@eveshipfit/dogma-engine` PR #319. */
export type BuffSource =
  | { type: "incoming_buff"; index: number }
  | { type: "incoming_effect"; index: number }
  | { type: "ship" }
  | { type: "mode" }
  | { type: "item"; index: number }
  | { type: "charge"; index: number };

/** A buff applied to the fit, and where it came from. */
export interface AppliedBuff {
  readonly id: number;
  readonly value: number;
  readonly from: BuffSource;
}

export type SlotType = Slot["type"];

/** The slots that hold stacks of a type, rather than one item each. */
export type BaySlotType = Extract<SlotType, "cargo" | "drone_bay" | "fighter_bay">;

/** The racks a ship has a fixed number of numbered slots in. */
export type Rack = "high" | "medium" | "low" | "rig" | "subsystem" | "service";

/** An item of a fit, as its index into `fit.items`. */
export type ItemRef = number;
