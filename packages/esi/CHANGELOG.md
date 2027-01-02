# @eveshipfit/esi

## 1.4.1

### Patch Changes

- Replace `AbortSignal.timeout()` with an `AbortController` + `setTimeout` helper that clears its timer once `fetch` settles, for React Native runtime compatibility. ([#456](https://github.com/EVEShipFit/eveship.fit/pull/456))

- Serialize `URLSearchParams` bodies with `.toString()` in `Sso.revoke()` and token requests for React Native `fetch` compatibility. ([#457](https://github.com/EVEShipFit/eveship.fit/pull/457))

## 1.4.0

### Minor Changes

- Add `character` and `characterCorporationHistory`, a character's public information ([#376](https://github.com/EVEShipFit/eveship.fit/pull/376))

## 1.3.0

### Minor Changes

- Save fits to a character in EVE ([#342](https://github.com/EVEShipFit/eveship.fit/pull/342))

## 1.2.0

### Minor Changes

- Fetch mutated items ([#335](https://github.com/EVEShipFit/eveship.fit/pull/335))

## 1.1.0

### Minor Changes

- Show the fittings of the logged-in character under Personal Fittings ([#199](https://github.com/EVEShipFit/eveship.fit/pull/199))

- Add `Sso`, to log in through EVE, and a character's skills and skill queue ([#190](https://github.com/EVEShipFit/eveship.fit/pull/190))

## 1.0.0

### Major Changes

- Add esi: a small ESI client for killmails and market prices ([#181](https://github.com/EVEShipFit/eveship.fit/pull/181))
