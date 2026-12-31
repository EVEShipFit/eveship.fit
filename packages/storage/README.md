# @eveshipfit/storage

Storage primitives, in-memory and browser backends, and persisted stores (`LocalFits` and `DamageProfiles`).

Part of [EVEShip.fit](https://eveship.fit).

## Install

```sh
npm install @eveshipfit/storage @eveshipfit/fitting
```

## Usage

`@eveshipfit/storage` owns the persistence contracts (`KeyValueStorage`, `SecretStorage`, `RecordStore`,
`LockProvider`, `ChangeChannel`) and the backend-agnostic store classes (`LocalFits`, `DamageProfiles`). Fit simulation
and codecs live in [`@eveshipfit/fitting`](https://www.npmjs.com/package/@eveshipfit/fitting); React bindings live in
[`@eveshipfit/react-hooks`](https://www.npmjs.com/package/@eveshipfit/react-hooks).

Backends are imported from their own subpath with matching factory functions:

### Browser (`@eveshipfit/storage/web`)

```ts
import { damageProfiles, localFits } from "@eveshipfit/storage/web";

const fits = localFits();
const profiles = damageProfiles();
```

`localFits` stores fits in IndexedDB, relays changes across tabs with `BroadcastChannel`, and asks for persistent
browser storage on save. `damageProfiles` stores damage profiles in `localStorage` and follows changes made in other
tabs through `storage` events.

The underlying browser adapters are exported from the same subpath: `recordStore`, `keyValueStorage`,
`localKeyValueStorage`, `sessionKeyValueStorage`, `secretStorage`, `lockProvider`, `broadcastChannel`,
`storageChannel`, and `requestPersistentStorage`.

### In-memory (`@eveshipfit/storage/memory`)

```ts
import { damageProfiles, localFits } from "@eveshipfit/storage/memory";

const fits = localFits();
await fits.save(fit);

const profiles = damageProfiles();
profiles.save({ name: "EM", profile: { em: 1, thermal: 0, kinetic: 0, explosive: 0 } });
```

`@eveshipfit/storage/memory` uses no DOM APIs and exports matching in-memory adapters (`recordStore`,
`keyValueStorage`, `secretStorage`, `lockProvider`, `changeChannel`, and `ChangeHub` for multi-instance sync in tests).

### Custom backends (`@eveshipfit/storage`)

To persist to another backend, implement `RecordStore` or `KeyValueStorage` and pass it directly to `LocalFits` or
`DamageProfiles`:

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
