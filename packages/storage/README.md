# @eveshipfit/storage

Storage primitives, in-memory and browser backends, and persisted stores (`LocalFits` and `DamageProfiles`).

Part of [EVEShip.fit](https://eveship.fit).

## Install

```sh
npm install @eveshipfit/storage @eveshipfit/fitting
```

## Usage

```ts
import { damageProfiles, localFits } from "@eveshipfit/storage/web";

const fits = localFits();
await fits.save(fit);

const profiles = damageProfiles();
profiles.save({ name: "EM", profile: { em: 1, thermal: 0, kinetic: 0, explosive: 0 } });
```

`@eveshipfit/storage` owns the persistence contracts (`KeyValueStorage`, `SecretStorage`, `RecordStore`,
`LockProvider`, `ChangeChannel`) and the backend-agnostic store classes (`LocalFits`, `DamageProfiles`). Fit simulation
and codecs live in [`@eveshipfit/fitting`](https://www.npmjs.com/package/@eveshipfit/fitting); React bindings live in
[`@eveshipfit/react-hooks`](https://www.npmjs.com/package/@eveshipfit/react-hooks).

### Backends

- **`@eveshipfit/storage/web`** — browser backend: `localFits` (IndexedDB, `BroadcastChannel`, persistent storage on
  save), `damageProfiles` (`localStorage` and `storage` events), and the individual adapters (`recordStore`,
  `keyValueStorage`, `localKeyValueStorage`, `sessionKeyValueStorage`, `secretStorage`, `lockProvider`,
  `broadcastChannel`, `storageChannel`, `requestPersistentStorage`).
- **`@eveshipfit/storage/memory`** — drop-in in-memory backend with no DOM APIs, exporting the same factories
  (`localFits`, `damageProfiles`, `recordStore`, `keyValueStorage`, `secretStorage`, `lockProvider`, `changeChannel`,
  and `ChangeHub` for multi-instance sync in tests).

### Custom backends

To persist to another backend, implement `RecordStore` or `KeyValueStorage` and pass it to `LocalFits` or
`DamageProfiles` from `@eveshipfit/storage`:

```ts
import { DamageProfiles, LocalFits } from "@eveshipfit/storage";

const fits = new LocalFits({ store, channel });
const profiles = new DamageProfiles({ storage, channel });
```

### React

`subscribe`, `list`, and `lists` are bound, so both stores work directly with `useSyncExternalStore`, or pass them to
`EveShipFitProvider` of [`@eveshipfit/react-hooks`](https://www.npmjs.com/package/@eveshipfit/react-hooks).

## License

MIT
