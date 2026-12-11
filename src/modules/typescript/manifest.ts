import {
  DECLARATION_FILES,
  JAVASCRIPT_FILES,
  TEST_FILES,
} from "../../entries/rules/typescript.ts"
import { defineManifest } from "../../lib/compose.ts"
import type { ModuleManifest } from "../../lib/types.ts"

/** `no-unknown-parameters` accepts `unknown` from tests' partial doubles and from declaration files describing code they do not own. */
const TYPE_SHAPE_OFF_IN: ReadonlyArray<string> = [
  ...TEST_FILES,
  ...DECLARATION_FILES,
]

export const typescriptManifest: ModuleManifest<
  | "explicit-return-types"
  | "max-cognitive-complexity"
  | "no-array-callback-reference"
  | "no-array-filter-map"
  | "no-array-for-each"
  | "no-array-method-this-argument"
  | "no-array-sort"
  | "no-chained-type-assertions"
  | "no-comments"
  | "no-conditional-empty-object-spread"
  | "no-focused-tests"
  | "no-insecure-random-id"
  | "no-instanceof"
  | "no-json-stringify-error"
  | "no-known-value-widening"
  | "no-lint-evasion"
  | "no-locale-compare"
  | "no-module-mocking"
  | "no-object-parameters"
  | "no-reduce-accumulator-copy"
  | "no-reflect-apply"
  | "no-reflect-get"
  | "no-runtime-typeof"
  | "no-swallowed-catch"
  | "no-swallowed-promise-catch"
  | "no-unknown-parameters"
  | "no-unknown-returns"
  | "no-unknown-type-aliases"
  | "no-unsafe-dictionary-type"
  | "no-useless-template-literal"
  | "no-widen-then-assert"
  | "require-readable-spacing"
  | "require-suppression-reason"
  | "typed-uninitialized-let"
> = defineManifest({
  name: "@dahaleez/typescript",
  plugin: new URL("./plugin.js", import.meta.url).href,
  enabledWhen: "always on, in every entry",
  rules: {
    "explicit-return-types": { offIn: [...TEST_FILES, ...JAVASCRIPT_FILES] },
    "max-cognitive-complexity": {},
    "no-array-callback-reference": {},
    "no-array-filter-map": {},
    "no-array-for-each": {},
    "no-array-method-this-argument": {},
    "no-array-sort": {},
    "no-chained-type-assertions": {},
    "no-comments": {},
    "no-conditional-empty-object-spread": {},
    "no-focused-tests": {},
    "no-insecure-random-id": { offIn: TEST_FILES },
    "no-instanceof": {},
    "no-json-stringify-error": {},
    "no-known-value-widening": {},
    "no-lint-evasion": {},
    "no-locale-compare": {},
    "no-module-mocking": { defaultOff: true },
    "no-object-parameters": {},
    "no-reduce-accumulator-copy": {},
    "no-reflect-apply": {},
    "no-reflect-get": {},
    "no-runtime-typeof": { offIn: TEST_FILES },
    "no-swallowed-catch": { offIn: TEST_FILES },
    "no-swallowed-promise-catch": { offIn: TEST_FILES },
    "no-unknown-parameters": { offIn: TYPE_SHAPE_OFF_IN },
    "no-unknown-returns": {},
    "no-unknown-type-aliases": {},
    "no-unsafe-dictionary-type": {},
    "no-useless-template-literal": {},
    "no-widen-then-assert": {},
    "require-readable-spacing": {},
    "require-suppression-reason": {},
    "typed-uninitialized-let": { offIn: JAVASCRIPT_FILES },
  },
})
