/** A source that loads every known price in one call (such as ESI's `/markets/prices`). */
export interface BulkPriceSource {
  /** Fetches the price in ISK of every type the source knows. */
  all(): Promise<ReadonlyMap<number, number>>;
}

/** A source that looks up the price of one type on demand (such as zKillboard). */
export interface TypePriceSource {
  /** The price of a type in ISK; undefined when the source has none. */
  price(typeId: number): Promise<number | undefined>;
}

/** A pluggable source of EVE type prices in ISK, either bulk or per-type. */
export type PriceSource = BulkPriceSource | TypePriceSource;
