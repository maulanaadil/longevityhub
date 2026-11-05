const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

const NO_PX = {
  selector:
    "Literal[value=/\\[[0-9]+(\\.[0-9]+)?px\\]/], TemplateElement[value.raw=/\\[[0-9]+(\\.[0-9]+)?px\\]/]",
  message:
    "Gunakan token rem dari @theme (text-md, max-w-drawer, size-4.5), bukan nilai px.",
};

module.exports = defineConfig([
  expoConfig,
  { files: ["src/web/**"], rules: { "no-restricted-syntax": ["error", NO_PX] } },
]);
