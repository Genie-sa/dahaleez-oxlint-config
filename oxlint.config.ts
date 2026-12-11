import { defineConfig } from "oxlint"

import { typescript } from "./dist/entries/typescript.js"

export default defineConfig({
  extends: [typescript({ vitest: true })],
  ignorePatterns: ["dist/**", "vendor/**", "docs/**"],
  rules: {
    // why: AST visitors group a guard with the code that handles that node.
    "@dahaleez/typescript/require-readable-spacing": [
      "error",
      { scope: "top-level" },
    ],
    "@dahaleez/typescript/no-comments": [
      "error",
      { jsdoc: "allow", allowTechnical: true },
    ],
  },
  overrides: [
    {
      files: ["src/modules/*/plugin.ts"],
      rules: { "import/no-default-export": "off" },
    },
  ],
})
