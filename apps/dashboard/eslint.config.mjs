import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const NO_PX = {
  selector:
    "Literal[value=/\\[[0-9]+(\\.[0-9]+)?px\\]/], TemplateElement[value.raw=/\\[[0-9]+(\\.[0-9]+)?px\\]/]",
  message:
    "Please use rem instead of px on @theme (text-md, max-w-drawer, size-4.5).",
};

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "next-env.d.ts"]),
  { rules: { "no-restricted-syntax": ["error", NO_PX] } },
]);
