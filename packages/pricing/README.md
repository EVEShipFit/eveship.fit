# @eveshipfit/pricing

Pluggable ISK price sources and a caching, fallback-chaining `Pricer` for EVE Online type IDs.

Part of [EVEShip.fit](https://eveship.fit).

## Scope

**Owns:**

- The `PriceSource` contracts (`BulkPriceSource` and `TypePriceSource`) for pluggable ISK price providers.
- Built-in sources: `esiPrices` (ESI `/markets/prices`, average price falling back to adjusted price) and
  `ZKillboardPriceSource` / `zKillboardPrices` (rate-limited zKillboard `/api/prices/{typeId}/` lookup).
- `Pricer`: ordered fallback chaining across sources, caching, in-flight request deduplication, and `subscribe` /
  `getSnapshot` notifications for `useSyncExternalStore` or non-React callers.

**Intentionally elsewhere:**

- Raw ESI HTTP transport and HTTP `Expires` caching live in `@eveshipfit/esi`.
- Fit-level cost aggregation (`fitPrice`, `fitPriceItems`) lives in `@eveshipfit/fitting`.
- React context and hooks (`useFitPrice`, `useTypePrice`) live in `@eveshipfit/react-hooks`.

Pure TypeScript with zero React or DOM dependencies (`"lib": ["es2024"]`).

## Install

```sh
npm install @eveshipfit/pricing @eveshipfit/esi
```

## Usage

```ts
import { Esi } from "@eveshipfit/esi";
import { Pricer, esiPrices, zKillboardPrices } from "@eveshipfit/pricing";

const esi = new Esi({ userAgent: "MyApp/1.0 (me@example.com; +https://example.com)" });
const pricer = new Pricer([esiPrices(esi), zKillboardPrices()]);

await pricer.price(587); // Rifter (from ESI)
await pricer.price(35834); // Keepstar (falls back to zKillboard)
```

### Custom price sources

Pass any object implementing `BulkPriceSource` (`all()`) or `TypePriceSource` (`price(typeId)`):

```ts
const jita = {
  async price(typeId: number): Promise<number | undefined> {
    // fetch from your market API
  },
};

const pricer = new Pricer([jita, esiPrices(esi), zKillboardPrices()]);
```

### React

`subscribe` and `getSnapshot` are bound, so `Pricer` goes straight into `useSyncExternalStore`:

```ts
const snapshot = useSyncExternalStore(pricer.subscribe, pricer.getSnapshot);
snapshot.price(587); // ISK, or undefined until loaded
snapshot.has(587); // true once settled across the source chain
```

Every update produces a new immutable `PriceSnapshot`.

## License

MIT
