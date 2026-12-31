import type { Esi, MarketPrice } from "@eveshipfit/esi";

import type { BulkPriceSource } from "./source.js";

/** ESI's market prices: each type's average price, falling back to its adjusted price. */
export function esiPrices(esi: Esi): BulkPriceSource {
  return {
    async all(): Promise<ReadonlyMap<number, number>> {
      const market = await esi.marketPrices();
      const prices = new Map<number, number>();
      for (const [typeId, entry] of market) {
        const price = marketPrice(entry);
        if (price !== undefined) prices.set(typeId, price);
      }
      return prices;
    },
  };
}

function marketPrice(entry: MarketPrice): number | undefined {
  if (entry.average_price !== undefined && Number.isFinite(entry.average_price) && entry.average_price > 0) {
    return entry.average_price;
  }
  if (entry.adjusted_price !== undefined && Number.isFinite(entry.adjusted_price) && entry.adjusted_price > 0) {
    return entry.adjusted_price;
  }
  return undefined;
}
