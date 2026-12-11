import { definePlugin } from "@oxlint/plugins"
import type { Plugin } from "@oxlint/plugins"

import type { RulesOf } from "../../lib/types.ts"
import { typescriptManifest } from "./manifest.ts"
import { explicitReturnTypes } from "./rules/explicit-return-types.ts"
import { maxCognitiveComplexity } from "./rules/max-cognitive-complexity.ts"
import { noArrayCallbackReference } from "./rules/no-array-callback-reference.ts"
import { noArrayFilterMap } from "./rules/no-array-filter-map.ts"
import { noArrayForEach } from "./rules/no-array-for-each.ts"
import { noArrayMethodThisArgument } from "./rules/no-array-method-this-argument.ts"
import { noArraySort } from "./rules/no-array-sort.ts"
import { noChainedTypeAssertions } from "./rules/no-chained-type-assertions.ts"
import { noComments } from "./rules/no-comments.ts"
import { noConditionalEmptyObjectSpread } from "./rules/no-conditional-empty-object-spread.ts"
import { noFocusedTests } from "./rules/no-focused-tests.ts"
import { noInsecureRandomId } from "./rules/no-insecure-random-id.ts"
import { noInstanceof } from "./rules/no-instanceof.ts"
import { noJsonStringifyError } from "./rules/no-json-stringify-error.ts"
import { noKnownValueWidening } from "./rules/no-known-value-widening.ts"
import { noLintEvasion } from "./rules/no-lint-evasion.ts"
import { noLocaleCompare } from "./rules/no-locale-compare.ts"
import { noModuleMocking } from "./rules/no-module-mocking.ts"
import { noObjectParameters } from "./rules/no-object-parameters.ts"
import { noReduceAccumulatorCopy } from "./rules/no-reduce-accumulator-copy.ts"
import { noReflectApply } from "./rules/no-reflect-apply.ts"
import { noReflectGet } from "./rules/no-reflect-get.ts"
import { noRuntimeTypeof } from "./rules/no-runtime-typeof.ts"
import { noSwallowedCatch } from "./rules/no-swallowed-catch.ts"
import { noSwallowedPromiseCatch } from "./rules/no-swallowed-promise-catch.ts"
import { noUnknownParameters } from "./rules/no-unknown-parameters.ts"
import { noUnknownReturns } from "./rules/no-unknown-returns.ts"
import { noUnknownTypeAliases } from "./rules/no-unknown-type-aliases.ts"
import { noUnsafeDictionaryType } from "./rules/no-unsafe-dictionary-type.ts"
import { noUselessTemplateLiteral } from "./rules/no-useless-template-literal.ts"
import { noWidenThenAssert } from "./rules/no-widen-then-assert.ts"
import { requireReadableSpacing } from "./rules/require-readable-spacing.ts"
import { requireSuppressionReason } from "./rules/require-suppression-reason.ts"
import { typedUninitializedLet } from "./rules/typed-uninitialized-let.ts"

const rules: RulesOf<typeof typescriptManifest> = {
  "explicit-return-types": explicitReturnTypes,
  "max-cognitive-complexity": maxCognitiveComplexity,
  "no-array-callback-reference": noArrayCallbackReference,
  "no-array-filter-map": noArrayFilterMap,
  "no-array-for-each": noArrayForEach,
  "no-array-method-this-argument": noArrayMethodThisArgument,
  "no-array-sort": noArraySort,
  "no-chained-type-assertions": noChainedTypeAssertions,
  "no-comments": noComments,
  "no-conditional-empty-object-spread": noConditionalEmptyObjectSpread,
  "no-focused-tests": noFocusedTests,
  "no-insecure-random-id": noInsecureRandomId,
  "no-instanceof": noInstanceof,
  "no-json-stringify-error": noJsonStringifyError,
  "no-known-value-widening": noKnownValueWidening,
  "no-lint-evasion": noLintEvasion,
  "no-locale-compare": noLocaleCompare,
  "no-module-mocking": noModuleMocking,
  "no-object-parameters": noObjectParameters,
  "no-reduce-accumulator-copy": noReduceAccumulatorCopy,
  "no-reflect-apply": noReflectApply,
  "no-reflect-get": noReflectGet,
  "no-runtime-typeof": noRuntimeTypeof,
  "no-swallowed-catch": noSwallowedCatch,
  "no-swallowed-promise-catch": noSwallowedPromiseCatch,
  "no-unknown-parameters": noUnknownParameters,
  "no-unknown-returns": noUnknownReturns,
  "no-unknown-type-aliases": noUnknownTypeAliases,
  "no-unsafe-dictionary-type": noUnsafeDictionaryType,
  "no-useless-template-literal": noUselessTemplateLiteral,
  "no-widen-then-assert": noWidenThenAssert,
  "require-readable-spacing": requireReadableSpacing,
  "require-suppression-reason": requireSuppressionReason,
  "typed-uninitialized-let": typedUninitializedLet,
}

const plugin: Plugin = definePlugin({
  meta: { name: typescriptManifest.name },
  rules,
})

export default plugin
