# @eveshipfit/react-hooks

React provider and hooks over [`@eveshipfit/fitting`](https://www.npmjs.com/package/@eveshipfit/fitting).

Part of [EVEShip.fit](https://eveship.fit).

## Install

```sh
npm install @eveshipfit/react-hooks @eveshipfit/fitting @eveshipfit/dogma-engine @eveshipfit/sde-loader @eveshipfit/sde @eveshipfit/images react
```

## Usage

Create the engine once (see `@eveshipfit/fitting`) and wrap the app in `EveShipFitProvider`:

```tsx
import { EveShipFitProvider, useAttribute, useFitStore, useSlots } from "@eveshipfit/react-hooks";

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

### Previews

`usePreview` shows what an edit would do; while it does, `useStats`, `useAttribute` and the slot hooks return the
previewed values, `useAttribute` says whether that is `"better"` or `"worse"`, and `useSlots` and `useFighterTubes`
which slots only the preview fills:

```tsx
const preview = usePreview();

<button onMouseEnter={() => preview.show((draft) => draft.fit(typeId))} onMouseLeave={() => preview.clear()} />;
```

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

To fly with a real character's skills, pass an `EsiCharacters` to the provider. `useCharacters().login` sends the
browser to EVE's login, read-only unless given `true`; the provider's `beforeLogin` runs just before it leaves. When it comes back, call `finishLogin` with the `code` and `state` of the URL, and pass the ID it
returns as the provider's `character`. Characters are kept in `localStorage`. `loadAll` loads every character's skills,
with what the skill queue finished, and their fittings into the `LocalFits` given, once per page; `refresh` loads one
again; `saveFit` saves a fit in EVE for a character that may; `remove` logs one out.

```tsx
const localFits = new LocalFits();
const characters = new EsiCharacters({
  esi,
  sso: new Sso({ clientId, redirectUri: location.origin + "/" }),
  engine: Promise.resolve(engine),
  localFits,
});

const code = url.searchParams.get("code");
const character = code ? String(await characters.finishLogin(code, url.searchParams.get("state")!)) : undefined;
characters.loadAll();

<EveShipFitProvider engine={engine} localFits={localFits} characters={characters} character={character}>
```

To fly with someone else's skills, pass an `ImportedCharacters` to the provider; `useCharacters().add` adds one
from a skill link or a skill list, and flies the fit with it. Imported characters are kept in `localStorage` and do
not update; one from a link replaces the one of the same EVE character.

Skill links use SkillQ's share format, so a link works on both sites: `https://eveship.fit/#skills:<data>` and
`https://skillq.net/#<data>`. Links from before December 2026, `https://eveship.fit/#skills:<characterId>/<data>` and
`https://skillq.net/share/<characterId>#<data>`, are still read. `EsiCharacters.shareLink` makes one for a logged-in
character, with its skill queue; `findSkillLink` finds one in pasted text, `skillLinkUrl` and `skillqUrl` give its
address, and `readSkillLink` reads its skills, with what the queue finished since. Like SkillQ, it refuses links over 30
days old, and links whose signature no longer matches the character's corporation, which it asks ESI for. Pass it the
`sde` too: only the older links can be read without. `queueCounted` is false when it could not tell what the queue
finished. `parseSkillList` of `@eveshipfit/fitting` reads a list with a skill and its level on each line.

```tsx
const importedCharacters = new ImportedCharacters();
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

`useLocalFits` lists, saves and removes fits in IndexedDB, and follows changes made in other tabs; pass a `LocalFits`
to the provider to store them elsewhere.

### Damage profiles

`useDamageProfiles` picks the damage profile the ehp is for: uniform, or one people made. Those are kept in
`localStorage` and follow changes made in other tabs; pass a `DamageProfiles` to the provider to store them elsewhere.
The pick itself is not kept; each provider starts at uniform.

## License

MIT
