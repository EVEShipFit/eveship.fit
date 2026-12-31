# @eveshipfit/characters

EVE Online pilot rosters: logged-in ESI characters (`EsiCharacters`) and imported skill lists or share links
(`ImportedCharacters`).

Part of [EVEShip.fit](https://eveship.fit).

## Install

```sh
npm install @eveshipfit/characters @eveshipfit/esi @eveshipfit/fitting @eveshipfit/skills @eveshipfit/storage
```

## Usage

### Logged-in characters (`EsiCharacters`)

`EsiCharacters` runs EVE's SSO login, rotates refresh tokens through a `SecretStorage` (and a `LockProvider` so
concurrent refreshes do not race), syncs skills and fittings into `LocalFits`, saves or deletes character fittings in
EVE, and creates SkillQ / EVEShip.fit skill share links:

```ts
import { DEFAULT_CHARACTERS_KEY, EsiCharacters } from "@eveshipfit/characters";
import { Esi, Sso } from "@eveshipfit/esi";
import {
  localFits,
  localKeyValueStorage,
  lockProvider,
  secretStorage,
  sessionKeyValueStorage,
  storageChannel,
} from "@eveshipfit/storage/web";

const storage = localKeyValueStorage()!;
const session = sessionKeyValueStorage()!;
const fits = localFits();

const characters = new EsiCharacters({
  esi: new Esi({ userAgent: "MyApp/1.0 (me@example.com; +https://example.com)" }),
  sso: new Sso({ clientId, redirectUri: "https://example.com/" }),
  engine: Promise.resolve(engine),
  localFits: fits,
  storage,
  session,
  secrets: secretStorage(storage),
  locks: lockProvider(),
  channel: storageChannel(DEFAULT_CHARACTERS_KEY),
});

const loginUrl = await characters.login();
// After EVE redirects back with `code` and `state`:
const characterId = await characters.finishLogin(code, state);
characters.loadAll();
```

### Imported characters (`ImportedCharacters`)

`ImportedCharacters` keeps read-only skill snapshots from share links or pasted skill lists:

```ts
import { DEFAULT_IMPORTED_CHARACTERS_KEY, ImportedCharacters } from "@eveshipfit/characters";
import { findSkillLink, readSkillLink } from "@eveshipfit/skills";
import { localKeyValueStorage, storageChannel } from "@eveshipfit/storage/web";

const imported = new ImportedCharacters({
  storage: localKeyValueStorage()!,
  channel: storageChannel(DEFAULT_IMPORTED_CHARACTERS_KEY),
});

const link = findSkillLink(pasted);
if (link !== undefined) {
  const shared = await readSkillLink(esi, link, Date.now(), engine.sde);
  imported.add({
    name: shared.name,
    characterId: shared.characterId,
    skills: shared.skills,
    updated: shared.shared,
  });
}
```

### Boundaries

`@eveshipfit/characters` owns pilot roster persistence, SSO token lifecycle, and ESI skill/fitting sync, with no DOM or
React dependencies. Pass storage primitives from [`@eveshipfit/storage`](https://www.npmjs.com/package/@eveshipfit/storage)
(`/web`, `/memory`, or a custom backend such as an OS keychain). Skill link codecs and missing-skill math live in
[`@eveshipfit/skills`](https://www.npmjs.com/package/@eveshipfit/skills); React bindings live in
[`@eveshipfit/react-hooks`](https://www.npmjs.com/package/@eveshipfit/react-hooks).

### React

`subscribe` and `list` are bound on both stores, so they work directly with `useSyncExternalStore`, or pass them to
`EveShipFitProvider` of [`@eveshipfit/react-hooks`](https://www.npmjs.com/package/@eveshipfit/react-hooks).

## License

MIT
