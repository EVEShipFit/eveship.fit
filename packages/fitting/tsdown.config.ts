import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    wasm: "src/wasm.ts",
  },
});
