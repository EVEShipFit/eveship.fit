---
"@eveshipfit/fitting": major
---

Move `createEngine` to `@eveshipfit/fitting/wasm` and decouple `Engine` from WASM via `DogmaBackend` (`@eveshipfit/dogma-engine` is now an optional peer dependency).

```diff
-import { createEngine } from "@eveshipfit/fitting";
+import { createEngine } from "@eveshipfit/fitting/wasm";
```

Direct `new Engine(...)` callers now pass a `DogmaBackend` and options object: `new Engine(sde, backend, { esi })`.
