import { definePlugin } from "@oxlint/plugins"
import type { Plugin } from "@oxlint/plugins"

import { bannedImportsRule } from "../../lib/banned-imports.ts"
import type { RulesOf } from "../../lib/types.ts"
import { effectManifest } from "./manifest.ts"
import { boundedRetry } from "./rules/bounded-retry.ts"
import { effectFnNameFormat } from "./rules/effect-fn-name-format.ts"
import { effectImportStyle } from "./rules/effect-import-style.ts"
import { layerProvideCompositionRootOnly } from "./rules/layer-provide-composition-root-only.ts"
import { noAbortPlumbing } from "./rules/no-abort-plumbing.ts"
import { noBlockingLayerAcquisition } from "./rules/no-blocking-layer-acquisition.ts"
import { noCatchAllCause } from "./rules/no-catch-all-cause.ts"
import { noDepsInterface } from "./rules/no-deps-interface.ts"
import { noDuplicateLayerFactoryCall } from "./rules/no-duplicate-layer-factory-call.ts"
import { noDynamicSpanName } from "./rules/no-dynamic-span-name.ts"
import { noEagerAcquire } from "./rules/no-eager-acquire.ts"
import { noEffectFnPipe } from "./rules/no-effect-fn-pipe.ts"
import { noEffectOrDie } from "./rules/no-effect-ordie.ts"
import { noEffectPromise } from "./rules/no-effect-promise.ts"
import { noEffectRunInTests } from "./rules/no-effect-run-in-tests.ts"
import { noErrorMessageMatching } from "./rules/no-error-message-matching.ts"
import { noExportedDecoder } from "./rules/no-exported-decoder.ts"
import { noFloatingEffect } from "./rules/no-floating-effect.ts"
import { noForkDetach } from "./rules/no-fork-detach.ts"
import { noHandRolledRetryLoop } from "./rules/no-hand-rolled-retry-loop.ts"
import { noHandRolledTypeGuards } from "./rules/no-hand-rolled-type-guards.ts"
import { noInlineSchemaCompile } from "./rules/no-inline-schema-compile.ts"
import { noInlineYield } from "./rules/no-inline-yield.ts"
import { noLayerFresh } from "./rules/no-layer-fresh.ts"
import { noLegacyApi } from "./rules/no-legacy-api.ts"
import { noManagedRuntimePerCall } from "./rules/no-managed-runtime-per-call.ts"
import { noManualTaggedConstruction } from "./rules/no-manual-tagged-construction.ts"
import { noModuleLevelMutableState } from "./rules/no-module-level-mutable-state.ts"
import { noMultipleCallbackResume } from "./rules/no-multiple-callback-resume.ts"
import { noMutationAfterUnsafeChunkWrap } from "./rules/no-mutation-after-unsafe-chunk-wrap.ts"
import { noNetworkInTransaction } from "./rules/no-network-in-transaction.ts"
import { noPerCallCacheConstruction } from "./rules/no-per-call-cache-construction.ts"
import { noPromiseInEffectCode } from "./rules/no-promise-in-effect-code.ts"
import { noRawGlobals } from "./rules/no-raw-globals.ts"
import { noRealSleepInEffectTests } from "./rules/no-real-sleep-in-effect-tests.ts"
import { noResultUnionTypes } from "./rules/no-result-union-types.ts"
import { noRunCollectOnUnboundedStream } from "./rules/no-run-collect-on-unbounded-stream.ts"
import { noRunOutsideRoot } from "./rules/no-run-outside-root.ts"
import { noRunSyncOnSuspendingEffect } from "./rules/no-run-sync-on-suspending-effect.ts"
import { noSequentialEffectAll } from "./rules/no-sequential-effect-all.ts"
import { noSwallowedFailure } from "./rules/no-swallowed-failure.ts"
import { noThrowInEffectGenerator } from "./rules/no-throw-in-effect-generator.ts"
import { noUnboundedConcurrency } from "./rules/no-unbounded-concurrency.ts"
import { noUnredactedValueInDiagnostic } from "./rules/no-unredacted-value-in-diagnostic.ts"
import { noUntypedTryPromiseCatch } from "./rules/no-untyped-try-promise-catch.ts"
import { noYieldWithoutStar } from "./rules/no-yield-without-star.ts"
import { preferArrayGuards } from "./rules/prefer-array-guards.ts"
import { preferFilterMap } from "./rules/prefer-filter-map.ts"
import { preferMatchTagsExhaustive } from "./rules/prefer-match-tags-exhaustive.ts"
import { preferNamedCombinators } from "./rules/prefer-named-combinators.ts"
import { preferPipeStyle } from "./rules/prefer-pipe-style.ts"
import { preferPredicateIsTagged } from "./rules/prefer-predicate-is-tagged.ts"
import { preferRunMain } from "./rules/prefer-run-main.ts"
import { preferSchemaTaggedUnion } from "./rules/prefer-schema-tagged-union.ts"
import { preferServiceOf } from "./rules/prefer-service-of.ts"
import { preferStructuredLogData } from "./rules/prefer-structured-log-data.ts"
import { preserveThrownCause } from "./rules/preserve-thrown-cause.ts"
import { requireBoundedCapacity } from "./rules/require-bounded-capacity.ts"
import { requireForceKillAfter } from "./rules/require-force-kill-after.ts"
import { requireRedactedSecretConfig } from "./rules/require-redacted-secret-config.ts"
import { taggedErrorShape } from "./rules/tagged-error-shape.ts"

const rules: RulesOf<typeof effectManifest> = {
  "banned-imports": bannedImportsRule(
    "Disallow Effect 3 package paths, Effect internals and validation libraries that Effect 4's `Schema` replaces."
  ),
  "no-effect-ordie": noEffectOrDie,
  "tagged-error-shape": taggedErrorShape,
  "no-error-message-matching": noErrorMessageMatching,
  "no-result-union-types": noResultUnionTypes,
  "no-effect-promise": noEffectPromise,
  "no-untyped-try-promise-catch": noUntypedTryPromiseCatch,
  "preserve-thrown-cause": preserveThrownCause,
  "no-catch-all-cause": noCatchAllCause,
  "no-swallowed-failure": noSwallowedFailure,
  "no-throw-in-effect-generator": noThrowInEffectGenerator,
  "effect-import-style": effectImportStyle,
  "layer-provide-composition-root-only": layerProvideCompositionRootOnly,
  "no-deps-interface": noDepsInterface,
  "no-blocking-layer-acquisition": noBlockingLayerAcquisition,
  "no-effect-fn-pipe": noEffectFnPipe,
  "no-inline-yield": noInlineYield,
  "prefer-array-guards": preferArrayGuards,
  "prefer-filter-map": preferFilterMap,
  "prefer-named-combinators": preferNamedCombinators,
  "prefer-pipe-style": preferPipeStyle,
  "prefer-service-of": preferServiceOf,
  "no-per-call-cache-construction": noPerCallCacheConstruction,
  "no-duplicate-layer-factory-call": noDuplicateLayerFactoryCall,
  "no-managed-runtime-per-call": noManagedRuntimePerCall,
  "prefer-run-main": preferRunMain,
  "no-run-sync-on-suspending-effect": noRunSyncOnSuspendingEffect,
  "no-module-level-mutable-state": noModuleLevelMutableState,
  "no-abort-plumbing": noAbortPlumbing,
  "no-run-outside-root": noRunOutsideRoot,
  "no-legacy-api": noLegacyApi,
  "no-layer-fresh": noLayerFresh,
  "no-raw-globals": noRawGlobals,
  "no-promise-in-effect-code": noPromiseInEffectCode,
  "no-floating-effect": noFloatingEffect,
  "no-yield-without-star": noYieldWithoutStar,
  "no-unbounded-concurrency": noUnboundedConcurrency,
  "no-sequential-effect-all": noSequentialEffectAll,
  "no-eager-acquire": noEagerAcquire,
  "require-force-kill-after": requireForceKillAfter,
  "no-run-collect-on-unbounded-stream": noRunCollectOnUnboundedStream,
  "no-fork-detach": noForkDetach,
  "bounded-retry": boundedRetry,
  "no-hand-rolled-retry-loop": noHandRolledRetryLoop,
  "require-bounded-capacity": requireBoundedCapacity,
  "no-network-in-transaction": noNetworkInTransaction,
  "no-multiple-callback-resume": noMultipleCallbackResume,
  "no-mutation-after-unsafe-chunk-wrap": noMutationAfterUnsafeChunkWrap,
  "no-exported-decoder": noExportedDecoder,
  "no-hand-rolled-type-guards": noHandRolledTypeGuards,
  "no-inline-schema-compile": noInlineSchemaCompile,
  "prefer-schema-tagged-union": preferSchemaTaggedUnion,
  "prefer-match-tags-exhaustive": preferMatchTagsExhaustive,
  "prefer-predicate-is-tagged": preferPredicateIsTagged,
  "no-manual-tagged-construction": noManualTaggedConstruction,
  "effect-fn-name-format": effectFnNameFormat,
  "no-dynamic-span-name": noDynamicSpanName,
  "prefer-structured-log-data": preferStructuredLogData,
  "no-unredacted-value-in-diagnostic": noUnredactedValueInDiagnostic,
  "require-redacted-secret-config": requireRedactedSecretConfig,
  "no-effect-run-in-tests": noEffectRunInTests,
  "no-real-sleep-in-effect-tests": noRealSleepInEffectTests,
}

const plugin: Plugin = definePlugin({
  meta: { name: effectManifest.name },
  rules,
})

export default plugin
