import type { BaySlotType, Engine, FitStore, ItemRef, Preview, Rack, Slot } from "@eveshipfit/fitting";
import type { Hologram } from "@eveshipfit/hologram";
import type { Images } from "@eveshipfit/images";
import type { Texts } from "@eveshipfit/sde-loader";
import type { ZKillboard } from "@eveshipfit/zkillboard";
import { createContext, useContext, type Context, type Dispatch, type SetStateAction } from "react";

import type { DamageProfiles } from "./damage-profiles.js";
import type { EsiCharacters } from "./esi-characters.js";
import type { ImportedCharacters } from "./imported-characters.js";
import type { FitOwner, LocalFits } from "./local-fits.js";

export type DragItem =
  | {
      type: "type";
      typeId: number;
      /** The bay it was taken from, so fitting it moves it out of there, unless copied. */
      from?: BaySlotType;
      /** The item of that bay it is, so a mutated one is fitted as it is. */
      ref?: number;
    }
  | { type: "hull"; typeId: number }
  | { type: "item"; ref: number };

export interface PreviewState {
  preview: Preview | undefined;
  show: (preview: Preview, target: string | undefined) => void;
  /** With `target`, only when that target showed the preview. */
  clear: (target: string | undefined) => void;
}

export interface DragState {
  dragging: DragItem | undefined;
  setDragging: (item: DragItem | undefined) => void;
}

/** A rack, the fighter bay, or an implant or booster slot; a booster slot without `index` is the next free one. */
export type BrowseTarget = Rack | "fighter_bay" | { readonly type: "implant" | "booster"; readonly index?: number };

export interface BrowseRequest {
  readonly target: BrowseTarget;
}

export interface BrowseState {
  request: BrowseRequest | undefined;
  setRequest: (request: BrowseRequest) => void;
}

/** A type the fit refused; `held` until released, else for a moment. */
export interface Refusal {
  readonly typeId: number;
  readonly held: boolean;
}

export interface RefusalState {
  refusal: Refusal | undefined;
  setRefusal: Dispatch<SetStateAction<Refusal | undefined>>;
}

/** A type to show the info of; with `ref`, as fitted there (as module or its charge) or as the fit's ship. */
export interface InfoTarget {
  readonly typeId: number;
  readonly ref?: ItemRef | "ship";
}

/** What the info points at, and on which side of it. */
export interface InfoAnchor {
  readonly element: Element;
  readonly side: "left" | "right";
}

export interface ShownInfo {
  readonly target: InfoTarget;
  readonly anchor?: InfoAnchor;
}

export interface InfoState {
  shown: ShownInfo | undefined;
  setShown: (shown: ShownInfo | undefined) => void;
}

/** The slot of a fitted module to mutate, and what the window points at. */
export interface ShownMutation {
  readonly slot: Slot;
  /** In the drone bay, the type the drones were before they were mutated. */
  readonly base?: number;
  /** In the cargo, the item, as everything there shares its slot. */
  readonly ref?: number;
  readonly anchor?: InfoAnchor;
}

export interface MutateState {
  shown: ShownMutation | undefined;
  setShown: (shown: ShownMutation | undefined) => void;
}

export interface CharacterState {
  /** The ID of the character flying the fit, as `useCharacters` lists it. */
  current: string;
  setCurrent: (id: string) => void;
  beforeLogin: (() => void) | undefined;
  /** Who saves go to since it was picked; undefined until then. */
  saveTo: FitOwner | undefined;
  setSaveTo: (owner: FitOwner) => void;
}

export interface DamageProfileState {
  /** The name of the profile the ehp is for; undefined for uniform. */
  current: string | undefined;
  setCurrent: (name: string | undefined) => void;
}

export const EngineContext = createContext<Engine | undefined>(undefined);
export const FitContext = createContext<FitStore | undefined>(undefined);
export const PreviewContext = createContext<PreviewState | undefined>(undefined);
export const DragContext = createContext<DragState | undefined>(undefined);
export const BrowseContext = createContext<BrowseState | undefined>(undefined);
export const RefusalContext = createContext<RefusalState | undefined>(undefined);
export const InfoContext = createContext<InfoState | undefined>(undefined);
export const MutateContext = createContext<MutateState | undefined>(undefined);
export const CharacterContext = createContext<CharacterState | undefined>(undefined);
export const DamageProfileContext = createContext<DamageProfileState | undefined>(undefined);
export const DamageProfilesContext = createContext<DamageProfiles | undefined>(undefined);
export const EsiCharactersContext = createContext<EsiCharacters | undefined>(undefined);
export const ImportedCharactersContext = createContext<ImportedCharacters | undefined>(undefined);
export const LocalFitsContext = createContext<LocalFits | undefined>(undefined);
export const ImagesContext = createContext<Images | undefined>(undefined);
export const HologramContext = createContext<Hologram | undefined>(undefined);
export const TextsContext = createContext<Texts | undefined>(undefined);
export const ZKillboardContext = createContext<ZKillboard | undefined>(undefined);

/** Like `useContext`, but throws outside the provider instead of returning `undefined`. */
export function useRequiredContext<T>(context: Context<T | undefined>, provider = "EveShipFitProvider"): T {
  const value = useContext(context);
  if (value === undefined) throw new Error(`This hook needs to be inside an <${provider}>`);
  return value;
}
