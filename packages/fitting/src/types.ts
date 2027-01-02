import type { Slot } from "@eveshipfit/dogma-engine";

export type {
  AppliedBuff,
  BuffSource,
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

export type SlotType = Slot["type"];

/** The slots that hold stacks of a type, rather than one item each. */
export type BaySlotType = Extract<SlotType, "cargo" | "drone_bay" | "fighter_bay">;

/** The racks a ship has a fixed number of numbered slots in. */
export type Rack = "high" | "medium" | "low" | "rig" | "subsystem" | "service";

/** An item of a fit, as its index into `fit.items`. */
export type ItemRef = number;
