# @eveshipfit/sde-loader

## 5.0.1

### Patch Changes

- Replace fixed-locale `Intl.Collator("en")` in `@eveshipfit/sde-loader` and `Intl.NumberFormat("en-US")` in `@eveshipfit/react` with pure-JS implementations so shared packages run on React Native runtimes without full `Intl` support. ([#458](https://github.com/EVEShipFit/eveship.fit/pull/458))

## 5.0.0

### Major Changes

- Require `@eveshipfit/sde` 16 or newer, and use its precise f64 values ([#438](https://github.com/EVEShipFit/eveship.fit/pull/438))

## 4.1.0

### Minor Changes

- Look up mutaplasmids ([#335](https://github.com/EVEShipFit/eveship.fit/pull/335))

## 4.0.0

### Major Changes

- Require `@eveshipfit/sde` 14 or newer, and add `Texts.typeBonuses` ([#312](https://github.com/EVEShipFit/eveship.fit/pull/312))

## 3.0.0

### Major Changes

- Require `@eveshipfit/sde` 13 or newer, and add `variations` and `SdeType.variationParentTypeId` ([#255](https://github.com/EVEShipFit/eveship.fit/pull/255))

## 2.1.0

### Minor Changes

- Add implants and boosters to the fitting wheel, and an Implants tab to the item browser ([#242](https://github.com/EVEShipFit/eveship.fit/pull/242))

## 2.0.0

### Major Changes

- Require `@eveshipfit/sde` 12 or newer, and add `typesInGroup`, `typesInCategory`, `typesInMarketGroup` and `SdeType.modeTypeIds` ([#240](https://github.com/EVEShipFit/eveship.fit/pull/240))

### Minor Changes

- Show the stats of drones and fighters in their tooltip ([#229](https://github.com/EVEShipFit/eveship.fit/pull/229))

## 1.4.0

### Minor Changes

- Show the max velocity in the tooltip of a microwarpdrive or afterburner ([#210](https://github.com/EVEShipFit/eveship.fit/pull/210))

## 1.3.0

### Minor Changes

- Show structures in the Hulls & Fits tab of the `ItemBrowser`, and sort hulls by meta as modules are ([#175](https://github.com/EVEShipFit/eveship.fit/pull/175))

### Patch Changes

- Include structure modules and rigs in `moduleTree` ([#176](https://github.com/EVEShipFit/eveship.fit/pull/176))

## 1.2.0

### Minor Changes

- Add `moduleSearch`, `chargeSearch`, `useModuleSearch` and `useChargeSearch`: what can be fitted and the charges, by root market group ([#165](https://github.com/EVEShipFit/eveship.fit/pull/165))

## 1.1.0

### Minor Changes

- Add `chargeTree`, the charges by market group, and `sortByMeta` ([#156](https://github.com/EVEShipFit/eveship.fit/pull/156))

- Add `loadTexts`: the text EVE shows when hovering an attribute, from `texts.dat` of `@eveshipfit/sde` 8 ([#146](https://github.com/EVEShipFit/eveship.fit/pull/146))

- Add `moduleTree` ([#152](https://github.com/EVEShipFit/eveship.fit/pull/152))

- Add `releaseDate` to `Sde`, `Names` and `Texts`: when their SDE build was released, from `@eveshipfit/sde` 8.3542233.1 ([#147](https://github.com/EVEShipFit/eveship.fit/pull/147))

## 1.0.0

### Major Changes

- Add sde-loader: typed lookups into sde.dat ([#110](https://github.com/EVEShipFit/eveship.fit/pull/110))
