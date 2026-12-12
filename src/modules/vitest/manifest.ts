import { defineManifest } from "../../lib/compose.ts"
import type { ModuleManifest } from "../../lib/types.ts"

export const DEFAULT_MAX_TIMEOUT_MS = 10_000

export const vitestManifest: ModuleManifest<
  | "no-fixed-wait-in-tests"
  | "no-flake-masking"
  | "no-flake-masking-timeout"
  | "no-test-doubles"
  | "no-test-exports"
  | "no-unsignaled-poll"
> = defineManifest({
  name: "@dahaleez/vitest",
  plugin: new URL("./plugin.js", import.meta.url).href,
  packages: ["vitest", "@effect/vitest"],
  option: "vitest",
  enabledWhen: "auto-enabled when `vitest` or `@effect/vitest` is a dependency",
  rules: {
    "no-fixed-wait-in-tests": {},
    "no-flake-masking": {},
    "no-flake-masking-timeout": {
      setting: ["error", { coveredAboveMs: DEFAULT_MAX_TIMEOUT_MS }],
    },
    "no-test-doubles": {},
    "no-test-exports": {},
    "no-unsignaled-poll": {},
  },
  builtinPlugins: ["vitest"],
  builtinRules: {
    // why: native vitest/no-focused-tests owns Vitest chains; the custom rule keeps other runners and aliases.
    "@dahaleez/typescript/no-focused-tests": ["error", { skipVitest: true }],
    "vitest/expect-expect": "error",
    "vitest/hoisted-apis-on-top": "error",
    "vitest/no-commented-out-tests": "error",
    "vitest/no-conditional-expect": "error",
    "vitest/no-conditional-tests": "error",
    "vitest/no-disabled-tests": "error",
    "vitest/no-duplicate-hooks": "error",
    "vitest/no-focused-tests": "error",
    "vitest/no-identical-title": "error",
    "vitest/no-import-node-test": "error",
    "vitest/no-interpolation-in-snapshots": "error",
    "vitest/no-mocks-import": "error",
    "vitest/no-standalone-expect": "error",
    "vitest/no-test-prefixes": "error",
    "vitest/no-test-return-statement": "error",
    "vitest/no-unneeded-async-expect-function": "error",
    "vitest/prefer-hooks-on-top": "error",
    "vitest/prefer-mock-promise-shorthand": "error",
    "vitest/prefer-spy-on": "error",
    "vitest/prefer-strict-equal": "error",
    "vitest/prefer-to-be": "error",
    "vitest/prefer-to-contain": "error",
    "vitest/prefer-to-have-length": "error",
    "vitest/prefer-todo": "error",
    "vitest/prefer-snapshot-hint": "error",
    "vitest/require-awaited-expect-poll": "error",
    "vitest/require-local-test-context-for-concurrent-snapshots": "error",
    "vitest/require-mock-type-parameters": "error",
    "vitest/require-to-throw-message": "error",
    "vitest/valid-describe-callback": "error",
    "vitest/valid-expect": "error",
    "vitest/valid-expect-in-promise": "error",
    "vitest/valid-title": "error",
    "vitest/warn-todo": "off",
  },
})
