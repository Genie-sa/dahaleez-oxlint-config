import { defineConfig } from "oxlint"

import { typescript } from "./dist/entries/typescript.js"

export default defineConfig({
  extends: [typescript({ vitest: true })],
  ignorePatterns: ["dist/**", "vendor/**", "docs/**"],
  rules: {
    "@dahaleez/typescript/no-comments": ["error", { jsdoc: "allow" }],
  },
  overrides: [
    {
      files: ["src/modules/*/plugin.ts"],
      rules: { "import/no-default-export": "off" },
    },
  ],
})
