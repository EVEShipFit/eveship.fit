# @eveshipfit/react

Headless, DOM-free React providers and hooks over [`@eveshipfit/fitting`](https://www.npmjs.com/package/@eveshipfit/fitting).

Part of [EVEShip.fit](https://eveship.fit).

## Install

```sh
npm install @eveshipfit/react @eveshipfit/fitting @eveshipfit/dogma-engine @eveshipfit/sde-loader @eveshipfit/sde react
```

`@eveshipfit/images` and `@eveshipfit/hologram` are optional peer dependencies — install them only when using
`ImagesProvider` or `HologramProvider`.

## Usage

Create the engine once (see `@eveshipfit/fitting`) and wrap the app in `EveShipFitProvider`:

```tsx
import { EveShipFitProvider, useAttribute, useFitStore, useSlots } from "@eveshipfit/react";

root.render(
  <EveShipFitProvider engine={engine}>
    <App />
  </EveShipFitProvider>,
);

function App() {
  const store = useFitStore();
  const lows = useSlots("low");
  const cpu = useAttribute("cpuLoad");

  return (
    <p>
      {lows.length} low slots, CPU {cpu.text}
      <button onClick={() => store.fit(2048)}>Fit Damage Control II</button>
    </p>
  );
}
```

Without a `fit`, the provider starts with an empty Rifter.

For an empty store of `createFit()`, `useHasFit` is false and the hooks that read the fit throw; check it before
showing those.

### Multiple fits (`EngineProvider` and `FitProvider`)

`EveShipFitProvider` composes two providers that you can use separately when showing more than one fit at a time:

- **`EngineProvider`** holds app-wide services: `engine`, `pricer`, `localFits`, `damageProfiles`, `characters`,
  `importedCharacters`, and `onLogin`.
- **`FitProvider`** holds per-fit state (`fit`, preview, character, damage profile, and editor coordination) and can be
  nested anywhere inside an `EngineProvider` (or `EveShipFitProvider`).

```tsx
import { EngineProvider, FitProvider } from "@eveshipfit/react";

<EngineProvider engine={engine} pricer={pricer} localFits={fits} damageProfiles={profiles}>
  <FitProvider fit={firstFit}>
    <FitView />
  </FitProvider>
  <FitProvider fit={secondFit}>
    <FitView />
  </FitProvider>
</EngineProvider>;
```

### Previews

`usePreview` shows what an edit would do; while it does, `useStats`, `useAttribute` and the slot hooks return the
previewed values, `useAttribute` says whether that is `"better"` or `"worse"`, and `useSlots` and `useFighterTubes`
which slots only the preview fills:

```tsx
const preview = usePreview();

<button onMouseEnter={() => preview.show((draft) => draft.fit(typeId))} onMouseLeave={() => preview.clear()} />;
```

### Slot actions, tooltips, and formatting

`useSlotActions` gives headless actions and drop validation for a rack slot (cycling state, toggling power, loading or
removing charges, unfitting, moving to cargo, mutating, previewing drops, and applying drops); `fitDragged` fits a
dragged type from a bay or browser onto a slot. `useModuleLines`, `useDroneLines`, and `useFighterLines` return
structured tooltip lines (`ModuleLine[]`) for fitted modules, drones, and fighter squadrons. `useFitLink` builds the
`eveship.fit` share URL for the current fit, and `useHasEffect` checks whether a type has a named dogma effect.

`formatNumber`, `formatDuration`, `formatClock`, `formatAttribute`, `unit`, `hitpoints`, `damagePerSecond`, `range`,
`slotName`, `violationText`, and `missingSkillViolations` format EVE values, slot names, and fitting violations without
requiring a DOM.

### Images

To draw EVE's images, wrap the app in an `ImagesProvider` with the `Images` of `@eveshipfit/images`, and serve its
`dist/images/` folder at the `baseUrl` given; `useImages` reads them. It needs no engine:

```tsx
const images = await loadImages({ url: "/images.dat" }, { baseUrl: "/images/" });

<ImagesProvider images={images}>
```

### Hologram

To show ships as the hologram EVE shows while you simulate a fit, wrap the app in a `HologramProvider` with the
`Hologram` of `@eveshipfit/hologram`, and serve its `dist/hologram/` folder at the `baseUrl` given; `useHologram`
reads it. Without a provider, `useHologram` gives undefined, and the wheel shows EVE's render of the ship instead:

```tsx
const hologram = await loadHologram({ url: "/hologram.dat" }, { baseUrl: "/hologram/" });

<HologramProvider hologram={hologram}>
```

### Texts

For the text EVE shows when hovering an attribute, wrap the app in a `TextsProvider` with the `Texts` of
`@eveshipfit/sde-loader`; `useAttributeTooltip` reads them:

```tsx
const texts = await loadTexts({ url: "/texts.dat" });

<TextsProvider texts={texts}>
```

### Browsing

`useMarketTree`, `useHullTree`, `useModuleTree` and `useChargeTree` give EVE's market, its ships, what goes on a ship and
its charges, cut down to what a filter keeps. `useModuleSearch` and `useChargeSearch` give what can be fitted and
the charges by root market group, as EVE shows search results. `useChargedModules` lists the fitted modules that load charges.
`usePlacement` says where a type goes, `useCanFit` whether it may go on the fit's ship, `useHasRoom` whether the fit
has a free slot for it, and `useDroneRoom` how many more drones of a type can be active. `useModes` gives the modes of the fit's ship.

### Skills

`useCharacters` picks who flies the fit; `useMissingSkills` says which skills that character lacks to use some types, or
a whole fit.

To fly with a real character's skills, pass an `EsiCharacters` (from
[`@eveshipfit/characters`](https://www.npmjs.com/package/@eveshipfit/characters)) and an `onLogin` handler (for
example, `(url) => location.assign(url)` on the web) to the provider. `useCharacters().login` opens EVE's login via
`onLogin`, read-only unless given `true`. When it comes back, call `finishLogin` with the `code` and `state` of the
URL, and pass the ID it returns as the provider's `character`. `loadAll` loads every character's skills, with what the
skill queue finished, and their fittings into the `LocalFits` given, once per session; `refresh` loads one again;
`saveFit` saves a fit in EVE for a character that may; `remove` logs one out.

```tsx
import { DEFAULT_CHARACTERS_KEY, EsiCharacters } from "@eveshipfit/characters";
import {
  localFits,
  localKeyValueStorage,
  lockProvider,
  secretStorage,
  sessionKeyValueStorage,
  storageChannel,
} from "@eveshipfit/storage/web";

const storage = localKeyValueStorage()!;
const fits = localFits();
const characters = new EsiCharacters({
  esi,
  sso: new Sso({ clientId, redirectUri: location.origin + "/" }),
  engine: Promise.resolve(engine),
  localFits: fits,
  storage,
  session: sessionKeyValueStorage()!,
  secrets: secretStorage(storage),
  locks: lockProvider(),
  channel: storageChannel(DEFAULT_CHARACTERS_KEY),
});

const code = url.searchParams.get("code");
const character = code ? String(await characters.finishLogin(code, url.searchParams.get("state")!)) : undefined;
characters.loadAll();

<EveShipFitProvider
  engine={engine}
  localFits={fits}
  characters={characters}
  character={character}
  onLogin={(loginUrl) => location.assign(loginUrl)}
>
```

To fly with someone else's skills, pass an `ImportedCharacters` (from
[`@eveshipfit/characters`](https://www.npmjs.com/package/@eveshipfit/characters)) to the provider;
`useCharacters().add` adds one from a skill link or a skill list, and flies the fit with it.

`EsiCharacters.shareLink` makes a skill link for a logged-in character, with its skill queue; reading links and
parsing skill lists live in [`@eveshipfit/skills`](https://www.npmjs.com/package/@eveshipfit/skills):

```tsx
import { DEFAULT_IMPORTED_CHARACTERS_KEY, ImportedCharacters } from "@eveshipfit/characters";
import { findSkillLink, readSkillLink } from "@eveshipfit/skills";
import { localKeyValueStorage, storageChannel } from "@eveshipfit/storage/web";

const importedCharacters = new ImportedCharacters({
  storage: localKeyValueStorage()!,
  channel: storageChannel(DEFAULT_IMPORTED_CHARACTERS_KEY),
});
const link = findSkillLink(pasted);
if (link !== undefined) {
  const shared = await readSkillLink(esi, link, Date.now(), engine.sde);
  importedCharacters.add({ name: shared.name, characterId: shared.characterId, skills: shared.skills, updated: shared.shared });
}

<EveShipFitProvider engine={engine} importedCharacters={importedCharacters}>
```

### Price

`useFitPrice` gives the fit's estimated price in ISK, from the provider's `pricer` (from
[`@eveshipfit/pricing`](https://www.npmjs.com/package/@eveshipfit/pricing)), or from the engine's `esi` when `pricer`
is left out; `undefined` without either, or until bulk prices are in. Like `useAttribute`, it says whether a preview
makes it `"better"` (cheaper) or `"worse"`. Its `items` list what the price adds up. `useTypePrice` prices a single
type through the same `pricer`.

### Saved fits

`useLocalFits` lists, saves and removes fits in the provider's `localFits` (from
[`@eveshipfit/storage`](https://www.npmjs.com/package/@eveshipfit/storage); in-memory when left out). Pass
`localFits()` from `@eveshipfit/storage/web` to persist fits in IndexedDB.

### Damage profiles

`useDamageProfiles` picks the damage profile the ehp is for: uniform, or one people made, kept in the provider's
`damageProfiles` (from [`@eveshipfit/storage`](https://www.npmjs.com/package/@eveshipfit/storage); in-memory when left
out). Pass `damageProfiles()` from `@eveshipfit/storage/web` to persist profiles in `localStorage`. Each `FitProvider`
starts at uniform unless `damageProfile` is given.

### Boundaries

`@eveshipfit/react` is a strictly DOM-free (`lib: ["es2024"]`, no `react-dom`) headless React layer. It owns providers,
React hooks, editor coordination state, slot actions, structured tooltip data, and EVE value/label formatting. Non-React
domain logic lives in [`@eveshipfit/fitting`](https://www.npmjs.com/package/@eveshipfit/fitting),
[`@eveshipfit/skills`](https://www.npmjs.com/package/@eveshipfit/skills),
[`@eveshipfit/pricing`](https://www.npmjs.com/package/@eveshipfit/pricing),
[`@eveshipfit/storage`](https://www.npmjs.com/package/@eveshipfit/storage), and
[`@eveshipfit/characters`](https://www.npmjs.com/package/@eveshipfit/characters); visual components and DOM bindings
live in [`@eveshipfit/ui-ingame`](https://www.npmjs.com/package/@eveshipfit/ui-ingame).

## License

MIT
