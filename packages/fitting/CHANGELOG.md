# @eveshipfit/fitting

## 4.0.1

### Patch Changes

- Replace `DecompressionStream` and `Blob.stream()` with pure-JS `fflate` (`gunzipSync` / `unzlibSync`) for legacy fit and SkillQ link decompression, enabling React Native runtime compatibility. ([#459](https://github.com/EVEShipFit/eveship.fit/pull/459))
- Updated dependencies [[`f2a21a3`](https://github.com/EVEShipFit/eveship.fit/commit/f2a21a3ea1de643150300e9abb53af2b33a63846), [`41de0ac`](https://github.com/EVEShipFit/eveship.fit/commit/41de0ac25fe7d07821d034fd5a77822b566c20ca), [`9745b2c`](https://github.com/EVEShipFit/eveship.fit/commit/9745b2c9ce2c82cd9f0f98f69d9decdd632307eb), [`01ba230`](https://github.com/EVEShipFit/eveship.fit/commit/01ba230342af35c55e1021c407d1ae8eb916968f)]:
  - @eveshipfit/esi@1.4.1
  - @eveshipfit/skills@1.0.1
  - @eveshipfit/sde-loader@5.0.1

## 4.0.0

### Major Changes

- Move `createEngine` to `@eveshipfit/fitting/wasm` and decouple `Engine` from WASM via `DogmaBackend` (`@eveshipfit/dogma-engine` is now an optional peer dependency). ([#454](https://github.com/EVEShipFit/eveship.fit/pull/454))

  ```diff
  -import { createEngine } from "@eveshipfit/fitting";
  +import { createEngine } from "@eveshipfit/fitting/wasm";
  ```

  Direct `new Engine(...)` callers now pass a `DogmaBackend` and options object: `new Engine(sde, backend, { esi })`.

## 3.0.0

### Major Changes

- Move `allSkills`, `parseSkillList`, and `missingSkills` to `@eveshipfit/skills` ([#443](https://github.com/EVEShipFit/eveship.fit/pull/443))

### Minor Changes

- Add `nextState`, `switchedRacks`, `movesTo`, `slotTakes`, `sensorAttributes`, `strongestSensor`, `violationKind`, and `countViolations` ([#445](https://github.com/EVEShipFit/eveship.fit/pull/445))

### Patch Changes

- Updated dependencies [[`febef06`](https://github.com/EVEShipFit/eveship.fit/commit/febef06827e1bcbd36d8b8f2ba567d493eb963bb)]:
  - @eveshipfit/skills@1.0.0

## 2.13.3

### Patch Changes

- Require `@eveshipfit/dogma-engine` 17.0.0 ([#440](https://github.com/EVEShipFit/eveship.fit/pull/440))

## 2.13.2

### Patch Changes

- Require `@eveshipfit/dogma-engine` 16.2.0 ([#438](https://github.com/EVEShipFit/eveship.fit/pull/438))
- Updated dependencies [[`b490a52`](https://github.com/EVEShipFit/eveship.fit/commit/b490a52f98713b55ba3a9e734b841c5c7c8fab40)]:
  - @eveshipfit/sde-loader@5.0.0

## 2.13.1

### Patch Changes

- Require `@eveshipfit/dogma-engine` 16.1.0 ([#436](https://github.com/EVEShipFit/eveship.fit/pull/436))

## 2.13.0

### Minor Changes

- Add `FitStore.fitBayItem`, which fits one item of a bay as it is, so a mutated module or drone keeps its roll ([#424](https://github.com/EVEShipFit/eveship.fit/pull/424))

- Add `FitStore.setBayItemMutation`, which mutates one item in the cargo, taking it off its stack, or turns it back onto the stack ([#426](https://github.com/EVEShipFit/eveship.fit/pull/426))

### Patch Changes

- `goesInBay` lets a rig go in the cargo; only unfitting it in space destroys it ([#421](https://github.com/EVEShipFit/eveship.fit/pull/421))

## 2.12.0

### Minor Changes

- Add `FitStore.fitFrom`, which moves an item from a bay onto the ship ([#410](https://github.com/EVEShipFit/eveship.fit/pull/410))

- Import any fit a user pastes, ESI fittings and killmails too ([#406](https://github.com/EVEShipFit/eveship.fit/pull/406))

- Add `FitStore.moveToBay` and `copyToBay`, which unfit items into a bay, and `goesInBay` ([#414](https://github.com/EVEShipFit/eveship.fit/pull/414))

- Import selects the line a fit failed on ([#407](https://github.com/EVEShipFit/eveship.fit/pull/407))

### Patch Changes

- A killmail link gets the module states EVE gives an imported fit ([#408](https://github.com/EVEShipFit/eveship.fit/pull/408))

- Require `@eveshipfit/dogma-engine` 16.0.0 ([#405](https://github.com/EVEShipFit/eveship.fit/pull/405))

## 2.11.0

### Minor Changes

- Only fit implants and boosters to a ship ([#399](https://github.com/EVEShipFit/eveship.fit/pull/399))

## 2.10.3

### Patch Changes

- Accept a deployable, like a Small Mobile Siphon Unit, as a hull ([#397](https://github.com/EVEShipFit/eveship.fit/pull/397))

## 2.10.2

### Patch Changes

- Read unpublished skills, like Polaris, in a skill list with `parseSkillList` ([#382](https://github.com/EVEShipFit/eveship.fit/pull/382))

## 2.10.1

### Patch Changes

- An edit that makes a fit already in the history goes back to it, instead of adding it again; turning a module off and on no longer fills the history. ([#379](https://github.com/EVEShipFit/eveship.fit/pull/379))

## 2.10.0

### Minor Changes

- Add `parseSkillList`, which reads a skill and its level from each line ([#376](https://github.com/EVEShipFit/eveship.fit/pull/376))

### Patch Changes

- Updated dependencies [[`79401fa`](https://github.com/EVEShipFit/eveship.fit/commit/79401fa07b780bf5cea7f444ccf1d93400930c24)]:
  - @eveshipfit/esi@1.4.0

## 2.9.2

### Patch Changes

- Require `@eveshipfit/dogma-engine` 15.2.0 ([#362](https://github.com/EVEShipFit/eveship.fit/pull/362))

## 2.9.1

### Patch Changes

- Require `@eveshipfit/dogma-engine` 15.1.0 ([#360](https://github.com/EVEShipFit/eveship.fit/pull/360))

## 2.9.0

### Minor Changes

- Add an empty fit store, `createFit()`, for before a hull is picked. `ItemBrowser` drops `noHullSelected`; `FittingWindow` shows its `placeholder` (by default "Pick a hull to start.") only while the store is empty, and ignores it otherwise ([#354](https://github.com/EVEShipFit/eveship.fit/pull/354))

## 2.8.0

### Minor Changes

- Save fits to a character in EVE ([#342](https://github.com/EVEShipFit/eveship.fit/pull/342))

### Patch Changes

- Updated dependencies [[`0f8b1c6`](https://github.com/EVEShipFit/eveship.fit/commit/0f8b1c6858d58c61318af15da48627750d61ce81)]:
  - @eveshipfit/esi@1.3.0

## 2.7.0

### Minor Changes

- Mutate drones, one at a time or several at once ([#341](https://github.com/EVEShipFit/eveship.fit/pull/341))

## 2.6.0

### Minor Changes

- Mutate modules into abyssal ones ([#335](https://github.com/EVEShipFit/eveship.fit/pull/335))

### Patch Changes

- Require `@eveshipfit/dogma-engine` 14.1.0 ([#335](https://github.com/EVEShipFit/eveship.fit/pull/335))
- Updated dependencies [[`e83c6ea`](https://github.com/EVEShipFit/eveship.fit/commit/e83c6eabcd5c074e3499b995dc8bf030fc146883), [`e83c6ea`](https://github.com/EVEShipFit/eveship.fit/commit/e83c6eabcd5c074e3499b995dc8bf030fc146883)]:
  - @eveshipfit/esi@1.2.0
  - @eveshipfit/sde-loader@4.1.0

## 2.5.1

### Patch Changes

- Require `@eveshipfit/dogma-engine` 14.0.0 ([#329](https://github.com/EVEShipFit/eveship.fit/pull/329))

## 2.5.0

### Minor Changes

- Add `fitPriceItems`, and `items` to `useFitPrice` ([#309](https://github.com/EVEShipFit/eveship.fit/pull/309))

- Hovering the Simulation History previews that fit ([#308](https://github.com/EVEShipFit/eveship.fit/pull/308))

### Patch Changes

- Require `@eveshipfit/dogma-engine` 13.7.0 ([#315](https://github.com/EVEShipFit/eveship.fit/pull/315))
- Updated dependencies [[`d390b93`](https://github.com/EVEShipFit/eveship.fit/commit/d390b93c44788ef41da764236fa7bfb550dae6b5)]:
  - @eveshipfit/sde-loader@4.0.0

## 2.4.1

### Patch Changes

- Structures, T3D modes and skills no longer go in the cargo ([#278](https://github.com/EVEShipFit/eveship.fit/pull/278))

- A charge no longer loads into modules in the cargo ([#272](https://github.com/EVEShipFit/eveship.fit/pull/272))

- Fitting the same type into a slot that already has it no longer adds to the history ([#261](https://github.com/EVEShipFit/eveship.fit/pull/261))

- Replacing a fit with the same fit no longer adds to the history ([#269](https://github.com/EVEShipFit/eveship.fit/pull/269))

## 2.4.0

### Minor Changes

- Show Info on fitted implants and boosters, and swap an implant for one of its variations ([#257](https://github.com/EVEShipFit/eveship.fit/pull/257))

## 2.3.0

### Minor Changes

- Pick a damage profile for the ehp, or make your own ([#254](https://github.com/EVEShipFit/eveship.fit/pull/254))

- Copy a module by dragging it to another slot with Ctrl (⌥ on Mac) held ([#245](https://github.com/EVEShipFit/eveship.fit/pull/245))

- `FittingWindow` takes a `placeholder` to show an empty wheel with a text instead of the fit, and `FitStore.clearHistory()` forgets all but the current fit ([#251](https://github.com/EVEShipFit/eveship.fit/pull/251))

- Add `FitStore.setType`, to swap a module for another, keeping its state and charge ([#255](https://github.com/EVEShipFit/eveship.fit/pull/255))

### Patch Changes

- Updated dependencies [[`b1d5ae3`](https://github.com/EVEShipFit/eveship.fit/commit/b1d5ae33ba3778a8514a4219a14c9cfcb8972ba9)]:
  - @eveshipfit/sde-loader@3.0.0

## 2.2.1

### Patch Changes

- Updated dependencies [[`25d67af`](https://github.com/EVEShipFit/eveship.fit/commit/25d67af9a312533dd5cfd93bbeac1b117a87c061)]:
  - @eveshipfit/sde-loader@2.1.0

## 2.2.0

### Minor Changes

- Start up faster: find skills and modes without reading every type, and render hidden item browser tabs after the rest ([#240](https://github.com/EVEShipFit/eveship.fit/pull/240))

- Accept a promise for the `wasm` option of `createEngine` ([#239](https://github.com/EVEShipFit/eveship.fit/pull/239))

### Patch Changes

- Show the fit sooner: find charges by their groups, and fill the item browser after the rest ([#241](https://github.com/EVEShipFit/eveship.fit/pull/241))

- Drag a squadron to another fighter tube, swapping it with what is there ([#225](https://github.com/EVEShipFit/eveship.fit/pull/225))
- Updated dependencies [[`bb4a838`](https://github.com/EVEShipFit/eveship.fit/commit/bb4a838cfac6ae9273a2f7f83258b64fcd0805ae), [`e0a09af`](https://github.com/EVEShipFit/eveship.fit/commit/e0a09af187df7daf47885e2594b185d304d1bbf8)]:
  - @eveshipfit/sde-loader@2.0.0

## 2.1.0

### Minor Changes

- Load fits from DNA, in `loadText` and as a `dna:` link, and require `@eveshipfit/dogma-engine` 13.4.0 ([#206](https://github.com/EVEShipFit/eveship.fit/pull/206))

- Add `Engine.saveLink`, and read `esf1` links ([#193](https://github.com/EVEShipFit/eveship.fit/pull/193))

- Show the fittings of the logged-in character under Personal Fittings ([#199](https://github.com/EVEShipFit/eveship.fit/pull/199))

- Add `Engine.loadText` and `Engine.saveText`, for EFT and esf/1 text ([#195](https://github.com/EVEShipFit/eveship.fit/pull/195))

- Set an imported EFT or ESI fit to the states EVE gives it ([#204](https://github.com/EVEShipFit/eveship.fit/pull/204))

- Switch the mode of a tactical destroyer or Anhinga on the fitting wheel ([#207](https://github.com/EVEShipFit/eveship.fit/pull/207))

- Add `loadV1Fits`, to read the fits v1 kept in localStorage ([#198](https://github.com/EVEShipFit/eveship.fit/pull/198))

### Patch Changes

- Put rigs offline and back online on the fitting wheel, and require `@eveshipfit/dogma-engine` 13.5.0 ([#209](https://github.com/EVEShipFit/eveship.fit/pull/209))
- Updated dependencies [[`0dd12de`](https://github.com/EVEShipFit/eveship.fit/commit/0dd12de0baf887771615a1c29addd345247b6ed8), [`1d62f20`](https://github.com/EVEShipFit/eveship.fit/commit/1d62f20580bb837e34f886d1b8d8849dea7f455c), [`d59db39`](https://github.com/EVEShipFit/eveship.fit/commit/d59db39904b94227efa7ed205b8db86a59470276)]:
  - @eveshipfit/esi@1.1.0
  - @eveshipfit/sde-loader@1.4.0

## 2.0.0

### Major Changes

- Killmail links need an `Esi` in `createEngine`'s `esi` option ([#181](https://github.com/EVEShipFit/eveship.fit/pull/181))

### Minor Changes

- Launch fighters: `fit` puts a full squadron in the first free tube of its kind, else in the fighter bay; add `fighterTubes` to `Stats`, `setSquadronSize` and `setFighterBayQuantity` to `FitStore`, and `fighterKind`, `squadronSize` and `tubeTakes` ([#179](https://github.com/EVEShipFit/eveship.fit/pull/179))

- Add `fitPrice`, and expose `Engine.esi` ([#182](https://github.com/EVEShipFit/eveship.fit/pull/182))

### Patch Changes

- `canFit` checks the tubes of a structure for a standup fighter ([#179](https://github.com/EVEShipFit/eveship.fit/pull/179))
- Updated dependencies [[`ff1ef59`](https://github.com/EVEShipFit/eveship.fit/commit/ff1ef59c6de6aee810583c60f582553e0c8d03eb)]:
  - @eveshipfit/esi@1.0.0

## 1.3.0

### Minor Changes

- Add `Engine.loadLink` to load the fit of an EVEShip.fit link, and require `@eveshipfit/dogma-engine` 13.1.0 ([#170](https://github.com/EVEShipFit/eveship.fit/pull/170))

- Add `fighterBay`, `structure` and `fuel` to `Stats`; a structure's cargo hold is no longer overloaded ([#173](https://github.com/EVEShipFit/eveship.fit/pull/173))

### Patch Changes

- Updated dependencies [[`a09defb`](https://github.com/EVEShipFit/eveship.fit/commit/a09defb750560c7aa22d4be61982e0a931fcd754), [`f8300fe`](https://github.com/EVEShipFit/eveship.fit/commit/f8300fe2efb9d5e30f28dc51a06572498006a7c3)]:
  - @eveshipfit/sde-loader@1.3.0

## 1.2.0

### Minor Changes

- `fit` only puts a type in the cargo when given the cargo slot, which takes anything ([#164](https://github.com/EVEShipFit/eveship.fit/pull/164))

- `remove` takes several items, as one step in the history ([#161](https://github.com/EVEShipFit/eveship.fit/pull/161))

- Add `setActiveDrones`, `setDroneQuantity` and `droneRoom`; new drones are active only while there is room ([#162](https://github.com/EVEShipFit/eveship.fit/pull/162))

- Add `setCargoQuantity` ([#161](https://github.com/EVEShipFit/eveship.fit/pull/161))

### Patch Changes

- Updated dependencies [[`afc982f`](https://github.com/EVEShipFit/eveship.fit/commit/afc982fa78202950eb5c91fba7dd3e5f55b68c4d)]:
  - @eveshipfit/sde-loader@1.2.0

## 1.1.0

### Minor Changes

- `canFit` follows more of EVE's hull rules ([#152](https://github.com/EVEShipFit/eveship.fit/pull/152))

- The `FitStore` history keeps every fit, with `goTo`, `historyLength` and `historyPosition`; add `Stats.droneBay` ([#142](https://github.com/EVEShipFit/eveship.fit/pull/142))

- Add `missingSkills`, the skills a character lacks to use some types, with the skills those skills need ([#150](https://github.com/EVEShipFit/eveship.fit/pull/150))

- Add `move` ([#154](https://github.com/EVEShipFit/eveship.fit/pull/154))

- Add `typesInUse` ([#151](https://github.com/EVEShipFit/eveship.fit/pull/151))

### Patch Changes

- Updated dependencies [[`2645240`](https://github.com/EVEShipFit/eveship.fit/commit/2645240608d9e0620598bcfed1464c57cab7ef22), [`22074fe`](https://github.com/EVEShipFit/eveship.fit/commit/22074fe43ed39e5464d8c5bf0b6d75d6f39287e2), [`9efea15`](https://github.com/EVEShipFit/eveship.fit/commit/9efea15cfd282fd5ab8e3273ea4a7279c503b477), [`fc205bc`](https://github.com/EVEShipFit/eveship.fit/commit/fc205bcc783f9e39f9645d6dbad305c8b10006bb)]:
  - @eveshipfit/sde-loader@1.1.0

## 1.0.0

### Major Changes

- Add fitting: a fit that recalculates itself ([#114](https://github.com/EVEShipFit/eveship.fit/pull/114))
