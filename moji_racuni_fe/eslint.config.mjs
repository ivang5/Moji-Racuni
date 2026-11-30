// @ts-check
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import { reactRefresh } from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["dist", "coverage"]),
  {
    files: ["**/*.{js,mjs,ts,mts,tsx}"],
    extends: [js.configs.recommended, tseslint.configs.recommended],
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite()],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // shadcn komponente uz komponentu izvoze i njene cva varijante
    files: ["src/components/ui/**/*.tsx"],
    rules: {
      "react-refresh/only-export-components": [
        "error",
        {
          allowConstantExport: true,
          allowCompoundComponents: true,
          allowExportNames: [
            "badgeVariants",
            "buttonVariants",
            "tabsListVariants",
            "toggleVariants",
          ],
        },
      ],
    },
  },
  {
    files: ["*.{js,mjs,ts,mts}"],
    languageOptions: {
      globals: globals.node,
    },
  },
]);
