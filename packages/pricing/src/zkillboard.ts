import type { TypePriceSource } from "./source.js";

const DEFAULT_BASE_URL = "https://zkillboard.com/api";
const DEFAULT_TIMEOUT = 10_000;
const DEFAULT_SPACING = 1_000;

export interface ZKillboardPriceSourceOptions {
  /** Base URL of zKillboard's API; `https://zkillboard.com/api` by default. */
  baseUrl?: string;
  /** Minimum milliseconds between requests; 1 000 by default. */
  spacing?: number;
  /** Request timeout in milliseconds; 10 000 by default. */
  timeout?: number;
}

/** A zKillboard price source; requests go one at a time, a second apart. */
export class ZKillboardPriceSource implements TypePriceSource {
  readonly #baseUrl: string;
  readonly #spacing: number;
  readonly #timeout: number;
  readonly #prices = new Map<number, Promise<number | undefined>>();
  #queue: Promise<unknown> = Promise.resolve();

  constructor(options: ZKillboardPriceSourceOptions = {}) {
    this.#baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
    this.#spacing = options.spacing ?? DEFAULT_SPACING;
    this.#timeout = options.timeout ?? DEFAULT_TIMEOUT;
  }

  /** zKillboard's current price of a type in ISK; undefined when it has none. */
  price(typeId: number): Promise<number | undefined> {
    let price = this.#prices.get(typeId);
    if (price === undefined) {
      const asked = this.#queued(() => fetchPrice(this.#baseUrl, this.#timeout, typeId));
      asked.catch(() => {
        if (this.#prices.get(typeId) === asked) this.#prices.delete(typeId);
      });
      this.#prices.set(typeId, asked);
      price = asked;
    }
    return price;
  }

  #queued<T>(request: () => Promise<T>): Promise<T> {
    const result = this.#queue.then(request);
    this.#queue = result.catch(() => {}).then(() => new Promise((resolve) => setTimeout(resolve, this.#spacing)));
    return result;
  }
}

/** Creates a zKillboard price source for types ESI has no market price for. */
export function zKillboardPrices(options?: ZKillboardPriceSourceOptions): ZKillboardPriceSource {
  return new ZKillboardPriceSource(options);
}

async function fetchPrice(baseUrl: string, timeout: number, typeId: number): Promise<number | undefined> {
  const response = await fetchWithTimeout(`${baseUrl}/prices/${typeId}/`, timeout);
  if (!response.ok) throw new Error(`zKillboard /prices/${typeId}/: HTTP ${response.status}`);
  const { currentPrice } = (await response.json()) as { currentPrice?: number | string };
  const price = Number(currentPrice);
  return price > 0.01 ? price : undefined;
}

async function fetchWithTimeout(url: string, timeout: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    const error = new Error("The operation timed out");
    error.name = "TimeoutError";
    controller.abort(error);
  }, timeout);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
