# @eveshipfit/pricing

## 1.0.1

### Patch Changes

- Replace `AbortSignal.timeout()` with an `AbortController` + `setTimeout` helper that clears its timer once `fetch` settles, for React Native runtime compatibility. ([#456](https://github.com/EVEShipFit/eveship.fit/pull/456))
- Updated dependencies [[`f2a21a3`](https://github.com/EVEShipFit/eveship.fit/commit/f2a21a3ea1de643150300e9abb53af2b33a63846), [`01ba230`](https://github.com/EVEShipFit/eveship.fit/commit/01ba230342af35c55e1021c407d1ae8eb916968f)]:
  - @eveshipfit/esi@1.4.1

## 1.0.0

### Major Changes

- Add `@eveshipfit/pricing`: pluggable ISK price sources (ESI, zKillboard) and `Pricer` ([#442](https://github.com/EVEShipFit/eveship.fit/pull/442))
