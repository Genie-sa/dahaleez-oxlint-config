import { TEST_FILES } from "../../entries/rules/typescript.ts"
import { defineManifest } from "../../lib/compose.ts"
import type { ModuleManifest } from "../../lib/types.ts"

const BANNED_IMPORTS = {
  paths: [
    { name: "zod", message: 'Decode with `Schema` from "effect".' },
    { name: "@effect/schema", message: 'Import `Schema` from "effect".' },
    {
      name: "@effect/platform",
      message: 'Effect 4 serves platform modules from "effect".',
    },
    { name: "@effect/sql", message: 'Import from "effect/sql".' },
    { name: "@effect/rpc", message: 'Import from "effect/rpc".' },
    { name: "@effect/cli", message: 'Import from "effect/cli".' },
    { name: "@effect/cluster", message: 'Import from "effect/cluster".' },
    { name: "@effect/workflow", message: 'Import from "effect/workflow".' },
    {
      name: "@effect/experimental",
      message: 'Effect 4 serves these modules from "effect".',
    },
    { name: "@effect/ai", message: 'Import from "effect/ai".' },
    {
      name: "@effect-atom/atom",
      message: 'Import `Atom` from "effect/reactivity".',
    },
    {
      name: "@effect-atom/atom-react",
      message: "Use `@effect/atom-react`, the Effect 4 React bindings.",
    },
    {
      name: "@effect/sql-drizzle",
      message:
        'It has no Effect 4 release; query through `SqlClient` from "effect/sql" with an Effect 4 `@effect/sql-*` driver.',
    },
    {
      name: "@effect/sql-kysely",
      message:
        'It has no Effect 4 release; query through `SqlClient` from "effect/sql" with an Effect 4 `@effect/sql-*` driver.',
    },
    {
      name: "@effect/typeclass",
      message: "Remove it; it has no Effect 4 release and pulls in Effect 3.",
    },
    {
      name: "@effect/printer",
      message: "Remove it; it has no Effect 4 release and pulls in Effect 3.",
    },
  ],
  patterns: [
    { group: ["zod/*"], message: 'Decode with `Schema` from "effect".' },
    {
      group: [
        "@effect/schema/*",
        "@effect/platform/*",
        "@effect/sql/*",
        "@effect/rpc/*",
        "@effect/cli/*",
        "@effect/cluster/*",
        "@effect/workflow/*",
        "@effect/experimental/*",
        "@effect/ai/*",
        "@effect-atom/*/*",
      ],
      message: 'Effect 4 serves these modules from "effect".',
    },
    {
      group: ["effect/unstable/*"],
      message: 'Effect 4 serves these modules from "effect/<area>".',
    },
    {
      group: [
        "effect/internal/*",
        "effect/*/internal/*",
        "@effect/*/internal/*",
      ],
      message: "Import the public module; internals change without notice.",
    },
  ],
}

export const effectManifest: ModuleManifest<
  | "banned-imports"
  | "no-effect-ordie"
  | "tagged-error-shape"
  | "no-error-message-matching"
  | "no-result-union-types"
  | "no-effect-promise"
  | "no-untyped-try-promise-catch"
  | "preserve-thrown-cause"
  | "no-catch-all-cause"
  | "no-swallowed-failure"
  | "no-throw-in-effect-generator"
  | "effect-import-style"
  | "layer-provide-composition-root-only"
  | "no-deps-interface"
  | "no-blocking-layer-acquisition"
  | "no-effect-fn-pipe"
  | "no-inline-yield"
  | "prefer-array-guards"
  | "prefer-filter-map"
  | "prefer-named-combinators"
  | "prefer-pipe-style"
  | "prefer-service-of"
  | "no-per-call-cache-construction"
  | "no-duplicate-layer-factory-call"
  | "no-managed-runtime-per-call"
  | "prefer-run-main"
  | "no-run-sync-on-suspending-effect"
  | "no-module-level-mutable-state"
  | "no-abort-plumbing"
  | "no-run-outside-root"
  | "no-legacy-api"
  | "no-layer-fresh"
  | "no-raw-globals"
  | "no-promise-in-effect-code"
  | "no-floating-effect"
  | "no-yield-without-star"
  | "no-unbounded-concurrency"
  | "no-sequential-effect-all"
  | "no-eager-acquire"
  | "require-force-kill-after"
  | "no-run-collect-on-unbounded-stream"
  | "no-fork-detach"
  | "bounded-retry"
  | "no-hand-rolled-retry-loop"
  | "require-bounded-capacity"
  | "no-network-in-transaction"
  | "no-multiple-callback-resume"
  | "no-mutation-after-unsafe-chunk-wrap"
  | "no-exported-decoder"
  | "no-hand-rolled-type-guards"
  | "no-inline-schema-compile"
  | "prefer-schema-tagged-union"
  | "prefer-match-tags-exhaustive"
  | "prefer-predicate-is-tagged"
  | "no-manual-tagged-construction"
  | "effect-fn-name-format"
  | "no-dynamic-span-name"
  | "prefer-structured-log-data"
  | "no-unredacted-value-in-diagnostic"
  | "require-redacted-secret-config"
  | "no-effect-run-in-tests"
  | "no-real-sleep-in-effect-tests"
> = defineManifest({
  name: "@dahaleez/effect",
  plugin: new URL("./plugin.js", import.meta.url).href,
  enabledWhen: "always on via `effect()`",
  rules: {
    "banned-imports": { setting: ["error", BANNED_IMPORTS] },
    "no-effect-ordie": {},
    "tagged-error-shape": {},
    "no-error-message-matching": {},
    "no-result-union-types": {},
    "no-effect-promise": {},
    "no-untyped-try-promise-catch": {},
    "preserve-thrown-cause": {},
    "no-catch-all-cause": {},
    "no-swallowed-failure": {},
    "no-throw-in-effect-generator": {},
    "effect-import-style": {},
    "layer-provide-composition-root-only": {},
    "no-deps-interface": {},
    "no-blocking-layer-acquisition": {},
    "no-effect-fn-pipe": {},
    "no-inline-yield": {},
    "prefer-array-guards": {},
    "prefer-filter-map": {},
    "prefer-named-combinators": {},
    "prefer-pipe-style": {},
    "prefer-service-of": {},
    "no-per-call-cache-construction": {},
    "no-duplicate-layer-factory-call": {},
    "no-managed-runtime-per-call": {},
    "prefer-run-main": {},
    "no-run-sync-on-suspending-effect": {},
    "no-module-level-mutable-state": {},
    "no-abort-plumbing": {},
    "no-run-outside-root": {},
    "no-legacy-api": {},
    "no-layer-fresh": { offIn: TEST_FILES },
    "no-raw-globals": {},
    "no-promise-in-effect-code": {},
    "no-floating-effect": {},
    "no-yield-without-star": {},
    "no-unbounded-concurrency": {},
    "no-sequential-effect-all": {},
    "no-eager-acquire": {},
    "require-force-kill-after": {},
    "no-run-collect-on-unbounded-stream": {},
    "no-fork-detach": {},
    "bounded-retry": {},
    "no-hand-rolled-retry-loop": { offIn: TEST_FILES },
    "require-bounded-capacity": { offIn: TEST_FILES },
    "no-network-in-transaction": { offIn: TEST_FILES },
    "no-multiple-callback-resume": {},
    "no-mutation-after-unsafe-chunk-wrap": {},
    "no-exported-decoder": {},
    "no-hand-rolled-type-guards": {},
    "no-inline-schema-compile": {},
    "prefer-schema-tagged-union": {},
    "prefer-match-tags-exhaustive": {},
    "prefer-predicate-is-tagged": {},
    "no-manual-tagged-construction": { offIn: TEST_FILES },
    "effect-fn-name-format": {},
    "no-dynamic-span-name": {},
    "prefer-structured-log-data": {},
    "no-unredacted-value-in-diagnostic": {},
    "require-redacted-secret-config": { offIn: TEST_FILES },
    "no-effect-run-in-tests": { packages: ["@effect/vitest"] },
    "no-real-sleep-in-effect-tests": { packages: ["@effect/vitest"] },
  },
})
