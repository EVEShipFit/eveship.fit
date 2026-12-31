import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts", "src/memory.ts", "src/web.ts"],
  tsconfig: "tsconfig.build.json",
});
