# @eveshipfit/sde-loader

Typed lookups into the EVE Online SDE as shipped by [`@eveshipfit/sde`](https://www.npmjs.com/package/@eveshipfit/sde).

Part of [EVEShip.fit](https://eveship.fit).

## Install

```sh
npm install @eveshipfit/sde-loader @eveshipfit/sde
```

`@eveshipfit/sde` holds the data files. You can also serve `sde.dat`, `names.dat` and `texts.dat` from elsewhere; they have to come
from a matching major version.

## Usage

The examples use Vite's `?url` imports to get the URL of a data file.

```ts
import sdeUrl from "@eveshipfit/sde/dist/sde.dat?url";
import { loadSde } from "@eveshipfit/sde-loader";

const sde = await loadSde({ url: sdeUrl });

const rifter = sde.type(587);
rifter?.name; // "Rifter"
sde.group(rifter!.groupId)?.name; // "Frigate"
rifter?.attributes.get(sde.attributeId("hiSlots")!); // 3

sde.typeByName("Rifter")?.id; // 587
sde.marketTree(); // the published market, root groups first
sde.moduleTree(); // what goes on a ship, by market group
sde.moduleSearch(); // what can be fitted, by root market group
sde.chargeTree(); // charges, by market group
sde.chargeSearch(); // charges, by root market group
sde.shipTree(); // published ships, by group and race
```

`loadSde`, `loadNames` and `loadTexts` take `{ url }` to fetch the file, or `{ bytes }` if you already have it.

To find a type by its name in any language EVE supports, for example when importing a fit:

```ts
import namesUrl from "@eveshipfit/sde/dist/names.dat?url";
import { loadNames } from "@eveshipfit/sde-loader";

const names = await loadNames({ url: namesUrl });
names.typeId("リフター"); // 587
```

For the text EVE shows when hovering an attribute:

```ts
import textsUrl from "@eveshipfit/sde/dist/texts.dat?url";
import { loadTexts } from "@eveshipfit/sde-loader";

const texts = await loadTexts({ url: textsUrl });
texts.attributeTooltip(sde.attributeId("scanResolution")!); // { title: "Scan Resolution", description: "Larger values …" }
```

### Boundaries

`@eveshipfit/sde-loader` owns read-only loading and indexing of EVE's static game data (types, attributes, effects,
market trees, localized names, and attribute tooltips), with no DOM or React dependencies. Ship fitting rules and
simulation live in [`@eveshipfit/fitting`](https://www.npmjs.com/package/@eveshipfit/fitting); skill list and link
logic lives in [`@eveshipfit/skills`](https://www.npmjs.com/package/@eveshipfit/skills).

## License

MIT
