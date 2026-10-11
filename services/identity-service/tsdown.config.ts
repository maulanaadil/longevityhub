import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/index.ts", "src/db/migrate.ts", "src/db/seed.ts"],
  format: "esm",
  platform: "node",
  target: "node24",
  dts: false,
  noExternal: [/^@repo\//],
});
