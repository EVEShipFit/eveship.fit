# @eveshipfit/skills

## 1.0.1

### Patch Changes

- Replace `DecompressionStream` and `Blob.stream()` with pure-JS `fflate` (`gunzipSync` / `unzlibSync`) for legacy fit and SkillQ link decompression, enabling React Native runtime compatibility. ([#459](https://github.com/EVEShipFit/eveship.fit/pull/459))
- Updated dependencies [[`f2a21a3`](https://github.com/EVEShipFit/eveship.fit/commit/f2a21a3ea1de643150300e9abb53af2b33a63846), [`9745b2c`](https://github.com/EVEShipFit/eveship.fit/commit/9745b2c9ce2c82cd9f0f98f69d9decdd632307eb), [`01ba230`](https://github.com/EVEShipFit/eveship.fit/commit/01ba230342af35c55e1021c407d1ae8eb916968f)]:
  - @eveshipfit/esi@1.4.1
  - @eveshipfit/sde-loader@5.0.1

## 1.0.0

### Major Changes

- Add `@eveshipfit/skills`: skill lists, missing skills, and share links ([#443](https://github.com/EVEShipFit/eveship.fit/pull/443))
