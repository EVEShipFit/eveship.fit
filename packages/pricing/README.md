# @eveshipfit/pricing

Prices for EVE Online types in ISK, from ESI, zKillboard, or your own source.

Part of [EVEShip.fit](https://eveship.fit).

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

await pricer.price(587); // a Rifter, from ESI
await pricer.price(35834); // a Keepstar, from zKillboard
```

A `Pricer` tries its sources in order and stops at the first one with a price. Answers are cached (including types no
source knows) and concurrent requests for the same type share one lookup; failed requests are not cached so they can be
tried again.

- `esiPrices(esi)` loads all market prices at once from [`@eveshipfit/esi`](https://www.npmjs.com/package/@eveshipfit/esi):
  a type's average price, else its adjusted price.
- `zKillboardPrices()` asks [zKillboard](https://zkillboard.com) one type at a time, a second apart, for types ESI has
  no market price for (like capital modules and Keepstars).

To add another price source, pass an object with `all()` (to load every price at once) or `price(typeId)` (to look up
one type on demand):

```ts
const jita = {
  async price(typeId: number): Promise<number | undefined> {
    // fetch from your market API
  },
};

const pricer = new Pricer([jita, esiPrices(esi), zKillboardPrices()]);
```

For the cost of a whole fit, pass `pricer.getSnapshot().price` to `fitPrice` of `@eveshipfit/fitting`.

### React

`subscribe` and `getSnapshot` are bound, so a `Pricer` goes straight into `useSyncExternalStore` (or pass it as
`pricer` to `EveShipFitProvider` of `@eveshipfit/react`):

```ts
const snapshot = useSyncExternalStore(pricer.subscribe, pricer.getSnapshot);
snapshot.price(587); // in ISK, or undefined until loaded
snapshot.has(587); // true once every source up to an answer has replied
```

Every change gives a new snapshot; old ones never change.

### Boundaries

`@eveshipfit/pricing` owns pluggable ISK price sources, fallback chaining, caching, in-flight deduplication, and
`subscribe` / `getSnapshot` notifications, with no DOM or React dependencies. Summing a fit's bill of materials lives
in [`@eveshipfit/fitting`](https://www.npmjs.com/package/@eveshipfit/fitting) (`fitPrice` / `fitPriceItems`); React
hooks (`useFitPrice`, `useTypePrice`) live in [`@eveshipfit/react`](https://www.npmjs.com/package/@eveshipfit/react).

## License

MIT
