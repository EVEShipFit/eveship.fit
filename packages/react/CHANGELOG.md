# @eveshipfit/react

## 1.0.2

### Patch Changes

- Replace fixed-locale `Intl.Collator("en")` in `@eveshipfit/sde-loader` and `Intl.NumberFormat("en-US")` in `@eveshipfit/react` with pure-JS implementations so shared packages run on React Native runtimes without full `Intl` support. ([#458](https://github.com/EVEShipFit/eveship.fit/pull/458))
- Updated dependencies [[`f2a21a3`](https://github.com/EVEShipFit/eveship.fit/commit/f2a21a3ea1de643150300e9abb53af2b33a63846), [`41de0ac`](https://github.com/EVEShipFit/eveship.fit/commit/41de0ac25fe7d07821d034fd5a77822b566c20ca), [`9745b2c`](https://github.com/EVEShipFit/eveship.fit/commit/9745b2c9ce2c82cd9f0f98f69d9decdd632307eb)]:
  - @eveshipfit/pricing@1.0.1
  - @eveshipfit/fitting@4.0.1
  - @eveshipfit/skills@1.0.1
  - @eveshipfit/sde-loader@5.0.1
  - @eveshipfit/characters@1.0.2
  - @eveshipfit/storage@1.0.2

## 1.0.1

### Patch Changes

- Updated dependencies [[`15d6afb`](https://github.com/EVEShipFit/eveship.fit/commit/15d6afbffdbaacca3bab83937f1dfd228fb23a97)]:
  - @eveshipfit/fitting@4.0.0
  - @eveshipfit/characters@1.0.1
  - @eveshipfit/storage@1.0.1

## 1.0.0

### Major Changes

- Replace `@eveshipfit/react-hooks` with DOM-free `@eveshipfit/react`, splitting `EveShipFitProvider` into `EngineProvider` and `FitProvider` ([#448](https://github.com/EVEShipFit/eveship.fit/pull/448))

- Move `EsiCharacters` and `ImportedCharacters` to `@eveshipfit/characters` ([#447](https://github.com/EVEShipFit/eveship.fit/pull/447))

- Take a `pricer` from `@eveshipfit/pricing` on `EveShipFitProvider` instead of `zkillboard` ([#442](https://github.com/EVEShipFit/eveship.fit/pull/442))

- Move skill link helpers to `@eveshipfit/skills` ([#443](https://github.com/EVEShipFit/eveship.fit/pull/443))

- Move `LocalFits` and `DamageProfiles` to `@eveshipfit/storage` ([#446](https://github.com/EVEShipFit/eveship.fit/pull/446))

### Minor Changes

- Move headless formatting, violation labels, tooltip lines, and slot actions to `@eveshipfit/react` ([#449](https://github.com/EVEShipFit/eveship.fit/pull/449))

### Patch Changes

- Use `"local"` instead of `"browser"` as the local `FitOwner` in `useFitSaving` ([#450](https://github.com/EVEShipFit/eveship.fit/pull/450))

- Mark `@eveshipfit/hologram` and `@eveshipfit/images` as optional peer dependencies ([#450](https://github.com/EVEShipFit/eveship.fit/pull/450))
- Updated dependencies [[`2ee2ef0`](https://github.com/EVEShipFit/eveship.fit/commit/2ee2ef0a5b6d1b3f1b7fa16381bd42cd3d310722), [`db233cc`](https://github.com/EVEShipFit/eveship.fit/commit/db233cc204fc8e5e15c8d5f3f5e9a588b8b99c80), [`febef06`](https://github.com/EVEShipFit/eveship.fit/commit/febef06827e1bcbd36d8b8f2ba567d493eb963bb), [`4e8a5d2`](https://github.com/EVEShipFit/eveship.fit/commit/4e8a5d25e48b6d51be3e55293ee73dfabecfdf94), [`dee92af`](https://github.com/EVEShipFit/eveship.fit/commit/dee92afe1bf2986a05848dc8fb1b384ea4d5ca28), [`febef06`](https://github.com/EVEShipFit/eveship.fit/commit/febef06827e1bcbd36d8b8f2ba567d493eb963bb), [`db2537b`](https://github.com/EVEShipFit/eveship.fit/commit/db2537ba05a3239a5eedbfe5b427ba4506ecd0b5)]:
  - @eveshipfit/characters@1.0.0
  - @eveshipfit/pricing@1.0.0
  - @eveshipfit/skills@1.0.0
  - @eveshipfit/storage@1.0.0
  - @eveshipfit/fitting@3.0.0
