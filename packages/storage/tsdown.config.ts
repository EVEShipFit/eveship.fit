import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    memory: "src/memory/index.ts",
    web: "src/web/index.ts",
  },
  tsconfig: "tsconfig.build.json",
});
