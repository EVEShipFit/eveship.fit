---
"@eveshipfit/pricing": major
"@eveshipfit/react-hooks": major
---

Replace `@eveshipfit/zkillboard` with `@eveshipfit/pricing`, providing pluggable ISK price sources (`esiPrices`, `ZKillboardPriceSource` / `zKillboardPrices`) and a caching, fallback-chaining `Pricer`, and update `EveShipFitProvider` to accept `pricer` instead of `zkillboard`.
