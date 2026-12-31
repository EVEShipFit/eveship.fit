import type { BulkPriceSource, PriceSource, TypePriceSource } from "./source.js";

/** An immutable view of the prices a `Pricer` currently knows. */
export interface PriceSnapshot {
  /** Whether every bulk price source has loaded; false when there are no sources. */
  readonly ready: boolean;
  /** The known price of `typeId` in ISK, or undefined if unknown or not yet loaded. */
  readonly price: (typeId: number) => number | undefined;
  /** Whether `typeId` has a settled answer (either a price, or every source had none). */
  readonly has: (typeId: number) => boolean;
}

export interface PricerOptions {
  /** Called when a background request started by `request()` fails; `console.error` by default. */
  onError?: (error: unknown) => void;
}

interface BulkSourceState {
  readonly kind: "bulk";
  readonly source: BulkPriceSource;
  prices: ReadonlyMap<number, number> | undefined;
  inFlight: Promise<ReadonlyMap<number, number>> | undefined;
}

interface TypeSourceState {
  readonly kind: "type";
  readonly source: TypePriceSource;
  prices: ReadonlyMap<number, number | undefined>;
  readonly inFlight: Map<number, Promise<number | undefined>>;
}

type SourceState = BulkSourceState | TypeSourceState;

type SourceSnapshot =
  | { readonly kind: "bulk"; readonly prices: ReadonlyMap<number, number> | undefined }
  | { readonly kind: "type"; readonly prices: ReadonlyMap<number, number | undefined> };

/**
 * Looks up EVE type prices in ISK across an ordered chain of price sources,
 * with caching, in-flight deduplication, and `subscribe` / `getSnapshot` notifications.
 */
export class Pricer {
  readonly #sources: readonly SourceState[];
  readonly #onError: (error: unknown) => void;
  readonly #listeners = new Set<() => void>();
  #generation = 0;
  #snapshot: PriceSnapshot;

  constructor(sources: readonly PriceSource[], options: PricerOptions = {}) {
    this.#sources = sources.map((source): SourceState =>
      "all" in source
        ? { kind: "bulk", source, prices: undefined, inFlight: undefined }
        : { kind: "type", source, prices: new Map(), inFlight: new Map() },
    );
    this.#onError = options.onError ?? ((error) => console.error(error));
    this.#snapshot = this.#buildSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  getSnapshot = (): PriceSnapshot => this.#snapshot;

  /** Loads every bulk source; resolves once all bulk sources are loaded. */
  async warm(): Promise<void> {
    const bulk = this.#sources.filter((state): state is BulkSourceState => state.kind === "bulk");
    await Promise.all(bulk.map((state) => this.#loadBulk(state)));
  }

  /** Fetches the price of `typeId` in ISK through the source chain; undefined if no source knows it. */
  async price(typeId: number): Promise<number | undefined> {
    for (const state of this.#sources) {
      if (state.kind === "bulk") {
        const prices = await this.#loadBulk(state);
        const found = positivePrice(prices.get(typeId));
        if (found !== undefined) return found;
      } else {
        const found = await this.#loadType(state, typeId);
        if (found !== undefined) return found;
      }
    }
    return undefined;
  }

  /** Fetches the prices of multiple types in parallel, sharing bulk loads and deduplicating in-flight lookups. */
  async prices(typeIds: Iterable<number>): Promise<ReadonlyMap<number, number | undefined>> {
    const unique = [...new Set(typeIds)];
    const entries = await Promise.all(unique.map(async (typeId) => [typeId, await this.price(typeId)] as const));
    return new Map(entries);
  }

  /**
   * Starts loading bulk sources and any unsettled `typeIds` in the background.
   * Failures are passed to `onError` instead of rejecting.
   */
  request(typeIds?: Iterable<number>): void {
    if (this.#sources.length === 0) return;
    if (typeIds === undefined) {
      this.warm().catch(this.#onError);
      return;
    }

    const unique = [...new Set(typeIds)].filter((typeId) => !this.#snapshot.has(typeId));
    if (unique.length === 0) return;

    if (!this.#snapshot.ready) {
      const generation = this.#generation;
      this.warm().then(() => {
        if (this.#generation !== generation) return;
        for (const typeId of unique) {
          if (!this.#snapshot.has(typeId)) this.price(typeId).catch(this.#onError);
        }
      }, this.#onError);
      return;
    }

    for (const typeId of unique) {
      this.price(typeId).catch(this.#onError);
    }
  }

  /** Clears all cached prices so subsequent lookups fetch fresh data. */
  clear(): void {
    this.#generation++;
    for (const state of this.#sources) {
      if (state.kind === "bulk") {
        state.prices = undefined;
        state.inFlight = undefined;
      } else {
        state.prices = new Map();
        state.inFlight.clear();
      }
    }
    this.#publish();
  }

  #loadBulk(state: BulkSourceState): Promise<ReadonlyMap<number, number>> {
    if (state.prices !== undefined) return Promise.resolve(state.prices);
    if (state.inFlight !== undefined) return state.inFlight;
    const generation = this.#generation;
    const loading = state.source.all().then(
      (prices) => {
        if (this.#generation === generation) {
          state.prices = prices;
          state.inFlight = undefined;
          this.#publish();
        }
        return prices;
      },
      (error: unknown) => {
        if (this.#generation === generation && state.inFlight === loading) {
          state.inFlight = undefined;
        }
        throw error;
      },
    );
    state.inFlight = loading;
    return loading;
  }

  #loadType(state: TypeSourceState, typeId: number): Promise<number | undefined> {
    if (state.prices.has(typeId)) return Promise.resolve(state.prices.get(typeId));
    const pending = state.inFlight.get(typeId);
    if (pending !== undefined) return pending;
    const generation = this.#generation;
    const loading = state.source.price(typeId).then(
      (price) => {
        const normalized = positivePrice(price);
        if (this.#generation === generation) {
          state.prices = new Map(state.prices).set(typeId, normalized);
          state.inFlight.delete(typeId);
          this.#publish();
        }
        return normalized;
      },
      (error: unknown) => {
        if (this.#generation === generation && state.inFlight.get(typeId) === loading) {
          state.inFlight.delete(typeId);
        }
        throw error;
      },
    );
    state.inFlight.set(typeId, loading);
    return loading;
  }

  #buildSnapshot(): PriceSnapshot {
    const sources: SourceSnapshot[] = this.#sources.map((state) =>
      state.kind === "bulk" ? { kind: "bulk", prices: state.prices } : { kind: "type", prices: state.prices },
    );
    const ready =
      sources.length > 0 && sources.every((source) => source.kind !== "bulk" || source.prices !== undefined);
    return {
      ready,
      price: (typeId) => resolve(sources, typeId).price,
      has: (typeId) => resolve(sources, typeId).settled,
    };
  }

  #publish(): void {
    this.#snapshot = this.#buildSnapshot();
    for (const listener of this.#listeners) listener();
  }
}

function resolve(sources: readonly SourceSnapshot[], typeId: number): { settled: boolean; price: number | undefined } {
  for (const source of sources) {
    if (source.kind === "bulk") {
      if (source.prices === undefined) return { settled: false, price: undefined };
      const found = positivePrice(source.prices.get(typeId));
      if (found !== undefined) return { settled: true, price: found };
    } else {
      if (!source.prices.has(typeId)) return { settled: false, price: undefined };
      const found = positivePrice(source.prices.get(typeId));
      if (found !== undefined) return { settled: true, price: found };
    }
  }
  return { settled: sources.length > 0, price: undefined };
}

function positivePrice(price: number | undefined): number | undefined {
  return price !== undefined && Number.isFinite(price) && price > 0 ? price : undefined;
}
