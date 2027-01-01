# @eveshipfit/fitting

EVE Online ship fits that recalculate themselves, on top of
[`@eveshipfit/dogma-engine`](https://www.npmjs.com/package/@eveshipfit/dogma-engine).

Part of [EVEShip.fit](https://eveship.fit).

## Install

```sh
npm install @eveshipfit/fitting @eveshipfit/dogma-engine @eveshipfit/esi @eveshipfit/sde-loader @eveshipfit/sde
```

`@eveshipfit/dogma-engine` is an optional peer dependency — only needed when using the `@eveshipfit/fitting/wasm`
adapter. Native runtimes without WebAssembly can import `@eveshipfit/fitting` directly and supply a custom
`DogmaBackend`.

## Usage

The examples use Vite's `?url` imports to get the URL of a data file.

```ts
import wasmUrl from "@eveshipfit/dogma-engine/esf_dogma_engine_bg.wasm?url";
import { createEngine } from "@eveshipfit/fitting/wasm";
import sdeUrl from "@eveshipfit/sde/dist/sde.dat?url";
import { loadSde } from "@eveshipfit/sde-loader";

const engine = await createEngine(await loadSde({ url: sdeUrl }), { wasm: wasmUrl });

const fit = engine.createFit({ ship: 587 }); // a Rifter
fit.fit(engine.sde.typeByName("200mm AutoCannon II")!.id); // first free high slot
fit.fit(engine.sde.typeByName("EMP S")!.id); // loaded into every gun that takes it
fit.move(0, { type: "high", index: 2 }); // to another slot, swapping with what is there

const { stats } = fit.getSnapshot();
stats.ship.get("cpuLoad");
stats.slots.high; // { used: 1, total: 3 }
stats.violations; // the fitting rules the fit breaks

fit.undo();
```

The WASM engine can hold only one SDE per page; `createEngine` (or `createWasmBackend`) with another one throws.

### Custom backends

To run on a runtime without WebAssembly (such as React Native / Hermes with a native Rust TurboModule), implement the
synchronous `DogmaBackend` interface and pass it to `Engine` from `@eveshipfit/fitting`:

```ts
import { Engine, type DogmaBackend } from "@eveshipfit/fitting";

const engine = new Engine(sde, backend, { esi });
```

Importing `@eveshipfit/fitting` has no runtime dependency on `@eveshipfit/dogma-engine`. `@eveshipfit/fitting/wasm`
provides `createWasmBackend` and `createEngine` for WebAssembly environments.

A fit is flown by a character with every skill at V, unless you pass another to `createFit` or `setCharacter`.

`createFit()` without a fit gives an empty store: `hasFit` is false, `getSnapshot` throws, and only `replace` changes it.

`loadLink` reads the fit of an EVEShip.fit link, or of `dna:<dna>`. A killmail link needs an `Esi` of
[`@eveshipfit/esi`](https://www.npmjs.com/package/@eveshipfit/esi) in `createEngine`'s `esi` option.

### React

`subscribe` and `getSnapshot` are bound, so a store goes straight into `useSyncExternalStore`:

```ts
const { fit, stats } = useSyncExternalStore(store.subscribe, store.getSnapshot);
```

Every change gives a new snapshot; old ones never change.

### Previews

`preview` shows what an edit would do, without doing it:

```ts
const { before, after } = fit.preview((draft) => draft.fit(typeId));
after.stats.ship.get("cpuLoad")! - before.stats.ship.get("cpuLoad")!;
```

### Rules

`placementOf`, `canFit`, `acceptsCharge` and `chargesFor` say where a type goes, whether a module fits a hull, and
which charges go in a module; for example to filter a market browser. `droneRoom` says how many more drones of a type
can be active. `fighterKind`, `squadronSize` and `tubeTakes` say which tubes a fighter takes, how big its squadron is,
and whether a tube can launch it. `modesOf` gives the modes of a ship, like a tactical destroyer's; a `FitStore` keeps
its fit in one of them, which `setMode` switches.

`switchedRacks` and `nextState` cycle a module's state; `movesTo` and `slotTakes` say whether a fitted item can move
to a slot or a type can be dropped onto one. `sensorAttributes` and `strongestSensor` pick a ship's strongest sensor.
`violationKind` and `countViolations` classify and count `stats.violations`.

`typesInUse` gives the types of a fit that need skills, for `missingSkills` of `@eveshipfit/skills`.

`fitPrice` says what a fit costs at a price per type, without implants and boosters. `fitPriceItems` lists what it adds up, one entry per type.

### Boundaries

`@eveshipfit/fitting` owns fit simulation (`Engine`, `FitStore`, previews, undo/redo), EVE fitting rules, fit codecs
(EFT, DNA, esf/1, killmails, ESI fittings, v1 fits), `typesInUse`, and fit bill-of-materials pricing, with no DOM or
React dependencies. Skill math and share links live in
[`@eveshipfit/skills`](https://www.npmjs.com/package/@eveshipfit/skills); price fetching lives in
[`@eveshipfit/pricing`](https://www.npmjs.com/package/@eveshipfit/pricing); fit persistence lives in
[`@eveshipfit/storage`](https://www.npmjs.com/package/@eveshipfit/storage); React bindings live in
[`@eveshipfit/react`](https://www.npmjs.com/package/@eveshipfit/react).

## License

MIT
