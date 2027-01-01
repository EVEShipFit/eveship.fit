---
"@eveshipfit/sde-loader": patch
"@eveshipfit/react": patch
---

Replace fixed-locale `Intl.Collator("en")` in `@eveshipfit/sde-loader` and `Intl.NumberFormat("en-US")` in `@eveshipfit/react` with pure-JS implementations so shared packages run on React Native runtimes without full `Intl` support.
