import type { Engine, Fit, FitStore } from "@eveshipfit/fitting";

import { EXAMPLE_FIT } from "./guides";

/** The example fit of the guides, and the user's own fit while the example is in its place. */
export class ExampleFit {
  readonly #engine: Engine;
  readonly #store: FitStore;
  /** The user's fit, that the example is shown instead of. */
  #own: Fit | undefined;
  /** The example as it was loaded. */
  #loaded: Fit | undefined;
  /** The example with what the user did to it so far; undefined while another fit is open. */
  #current: Fit | undefined;

  constructor(engine: Engine, store: FitStore) {
    this.#engine = engine;
    this.#store = store;
    store.subscribe(this.#follow);
  }

  /** The example is open, just as it was loaded. */
  get isUntouched(): boolean {
    return this.#current !== undefined && this.#current === this.#loaded;
  }

  /** The fit to keep for the user: theirs, also while the example is in its place. */
  get fitToKeep(): Fit | undefined {
    return this.#own ?? (this.#store.hasFit ? this.#store.getSnapshot().fit : undefined);
  }

  /** Opens the example as it was at first. */
  show() {
    const own = this.#current === undefined && this.#store.hasFit ? this.#store.getSnapshot().fit : this.#own;
    this.#current = undefined;
    this.#store.replace(this.#engine.loadText(EXAMPLE_FIT, this.#store.character));
    this.#own = own;
    this.#loaded = this.#current = this.#store.getSnapshot().fit;
  }

  /** Opens the user's own fit again, if the example is in its place. */
  putBack() {
    const own = this.#own;
    if (own === undefined) return;
    this.#own = this.#current = undefined;
    this.#store.replace(own);
  }

  /** Once the user opens another fit, that is their own. */
  readonly #follow = () => {
    if (this.#current === undefined) return;
    const { fit } = this.#store.getSnapshot();
    if (isAnother(this.#current, fit)) this.#own = this.#current = undefined;
    else this.#current = fit;
  };
}

/** Whether `next` is another fit, and not an edit of `fit`: an edit never changes both the name and the items. */
function isAnother(fit: Fit, next: Fit): boolean {
  return fit.ship.type_id !== next.ship.type_id || (fit.name !== next.name && fit.items !== next.items);
}
