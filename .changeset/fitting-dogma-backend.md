---
"@eveshipfit/fitting": major
---

Decouple `@eveshipfit/fitting` from `@eveshipfit/dogma-engine` (WASM) via a synchronous `DogmaBackend` interface so runtimes without WebAssembly (such as React Native / Hermes) can supply a native backend. Move `createEngine` and the WASM adapter (`createWasmBackend`) to `@eveshipfit/fitting/wasm`, mark `@eveshipfit/dogma-engine` as an optional peer dependency, require `backend` in `new Engine(sde, backend, options?)`, and use a plain structural `DogmaError` contract in `isDogmaError` and `failedLine`.
