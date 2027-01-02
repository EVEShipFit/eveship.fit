import type { CharacterFitting, Esi, FittingItem as EsiFittingItem, NewCharacterFitting } from "@eveshipfit/esi";
import type { Sde } from "@eveshipfit/sde-loader";
import { allSkills } from "@eveshipfit/skills";

import type { DogmaBackend } from "./backend.js";
import { emptyFit } from "./edits.js";
import { loadLink, saveLink } from "./link.js";
import { postLoad } from "./post-load.js";
import { chargesPerLoad } from "./price.js";
import type { IncomingContext, IncomingSource } from "./projections.js";
import type { MutationRoll } from "./rules/mutation.js";
import { Stats } from "./stats.js";
import { FitStore, type Calculator } from "./store.js";
import { loadText, saveText, type TextFormat } from "./text.js";
import type { Character, Fit, Projection } from "./types.js";

export interface EngineOptions {
  /** ESI, for killmail links and market prices. */
  esi?: Esi;
}

export class Engine implements Calculator {
  readonly sde: Sde;
  readonly backend: DogmaBackend;
  readonly esi: Esi | undefined;
  #defaultCharacter: Character | undefined;
  readonly #beacons = new Map<number, Projection>();

  constructor(sde: Sde, backend: DogmaBackend, options: EngineOptions = {}) {
    this.sde = sde;
    this.backend = backend;
    this.esi = options.esi;
  }

  /** Every published skill at level V; what a fit is flown by until told otherwise. */
  get defaultCharacter(): Character {
    this.#defaultCharacter ??= allSkills(this.sde, 5);
    return this.#defaultCharacter;
  }

  /** Without `fit`, an empty store until a fit is put in with `replace`. */
  createFit(
    fit?: Fit | { ship: number },
    character: Character = this.defaultCharacter,
    incoming?: readonly IncomingSource[],
  ): FitStore {
    return new FitStore(
      this,
      fit === undefined || "items" in fit ? fit : emptyFit(fit.ship),
      character,
      undefined,
      incoming,
    );
  }

  /** What a beacon in space hands to every fit in there with it, cached per type ID. */
  beacon(typeId: number): Projection {
    let cached = this.#beacons.get(typeId);
    if (cached === undefined) {
      cached = this.backend.beacon(typeId);
      this.#beacons.set(typeId, cached);
    }
    return cached;
  }

  calculate(fit: Fit, character: Character = this.defaultCharacter, incoming?: IncomingContext): Stats {
    return new Stats(this.sde, fit, this.backend.calculate({ ...fit, character }, { validate: true }), incoming);
  }

  /** The fit of an EVEShip.fit link, as the `fit` value of its query string. */
  loadLink(link: string, character: Character = this.defaultCharacter): Promise<Fit> {
    return loadLink(this.backend, link, this.esi, character);
  }

  /** The `fit` value of an EVEShip.fit link to the fit. */
  saveLink(fit: Fit): string {
    return saveLink(this.backend, fit);
  }

  /** The fit in EFT, DNA, esf/1 or an esf/1 link, or an ESI fitting or killmail as JSON: whatever a user pastes. */
  loadText(text: string, character: Character = this.defaultCharacter): Fit {
    return loadText(this.backend, text, character);
  }

  saveText(fit: Fit, format: TextFormat): string {
    return saveText(this.backend, fit, format);
  }

  /** How a mutated item in game was rolled, by its type ID and item ID. */
  async loadMutation(typeId: number, itemId: number): Promise<MutationRoll> {
    if (this.esi === undefined) throw new Error("Looking up a mutated item needs the engine to have `esi`");
    const item = await this.esi.dynamicItem(typeId, itemId);
    const plasmid = this.sde.mutaplasmid(item.mutator_type_id);
    if (plasmid === undefined) throw new Error(`Unknown mutaplasmid ${item.mutator_type_id}`);
    const attributes: Record<number, number> = {};
    for (const { attribute_id, value } of item.dogma_attributes) {
      if (plasmid.attributes.has(attribute_id)) attributes[attribute_id] = value;
    }
    return { base: item.source_type_id, mutaplasmid: plasmid.id, attributes };
  }

  /** The fit of a fitting a character saved in game. */
  loadEsiFitting(fitting: CharacterFitting, character: Character = this.defaultCharacter): Fit {
    return postLoad(this.backend, this.backend.loadEsiFitting(fitting), character);
  }

  /** The fit as a fitting a character can save in game: mutated items as their base, and a load of each charge in cargo. */
  saveEsiFitting(fit: Fit): NewCharacterFitting {
    const items = fit.items.map(({ mutation, ...item }) =>
      mutation === undefined ? item : { ...item, type_id: mutation.base },
    );
    const saved = this.backend.saveEsiFitting({ ...fit, items });
    return { description: "", ...saved, items: [...saved.items, ...cargoCharges(this.sde, fit)] };
  }
}

/** One load per module of each loaded charge the cargo does not hold, as ESI fitting items. */
function cargoCharges(sde: Sde, fit: Fit): EsiFittingItem[] {
  const inCargo = new Set(fit.items.filter((item) => item.slot.type === "cargo").map((item) => item.type_id));
  const quantities = new Map<number, number>();
  for (const { type_id, charge } of fit.items) {
    if (charge === undefined || inCargo.has(charge.type_id)) continue;
    quantities.set(
      charge.type_id,
      (quantities.get(charge.type_id) ?? 0) + chargesPerLoad(sde, type_id, charge.type_id),
    );
  }
  return [...quantities]
    .filter(([, quantity]) => quantity > 0)
    .map(([type_id, quantity]) => ({ type_id, flag: "Cargo", quantity }));
}
