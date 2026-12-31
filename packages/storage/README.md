# @eveshipfit/storage

Storage primitives, in-memory and browser backends, and persisted stores (`LocalFits` and `DamageProfiles`).

Part of [EVEShip.fit](https://eveship.fit).

## Install

```sh
npm install @eveshipfit/storage @eveshipfit/fitting
```

## Usage

`@eveshipfit/storage` owns persistence contracts (`KeyValueStorage`, `SecretStorage`, `RecordStore`, `LockProvider`,
`ChangeChannel`) and persisted stores (`LocalFits`, `DamageProfiles`). Fit simulation and codecs live in
[`@eveshipfit/fitting`](https://www.npmjs.com/package/@eveshipfit/fitting); React bindings live in
[`@eveshipfit/react-hooks`](https://www.npmjs.com/package/@eveshipfit/react-hooks).

### Browser storage (`@eveshipfit/storage/web`)

```ts
import { webDamageProfiles, webLocalFits } from "@eveshipfit/storage/web";

const localFits = webLocalFits();
const damageProfiles = webDamageProfiles();
```

`webLocalFits` stores fits in IndexedDB, relays changes across tabs with `BroadcastChannel`, and asks for persistent
browser storage on save. `webDamageProfiles` stores damage profiles in `localStorage` and follows changes made in other
tabs through `storage` events.

The underlying browser adapters are exported individually too (`indexedDbRecordStore`, `webKeyValueStorage`,
`localKeyValueStorage`, `sessionKeyValueStorage`, `webSecretStorage`, `webLockProvider`, `broadcastChangeChannel`,
`storageChangeChannel`, `requestPersistentStorage`).

### In-memory and custom backends

With no options, `LocalFits` and `DamageProfiles` keep their data in memory, with no DOM APIs:

```ts
import { DamageProfiles, LocalFits, MemoryChangeHub, memoryRecordStore } from "@eveshipfit/storage";

const fits = new LocalFits();
await fits.save(fit);

const profiles = new DamageProfiles();
profiles.save({ name: "EM", profile: { em: 1, thermal: 0, kinetic: 0, explosive: 0 } });
```

Pass your own `RecordStore`, `KeyValueStorage`, or `ChangeChannel` to persist to another backend (or import the
in-memory helpers from `@eveshipfit/storage/memory` for tests).

### React

`subscribe`, `list`, and `lists` are bound, so both stores work directly with `useSyncExternalStore`, or pass them to
`EveShipFitProvider` of [`@eveshipfit/react-hooks`](https://www.npmjs.com/package/@eveshipfit/react-hooks).

## License

MIT
