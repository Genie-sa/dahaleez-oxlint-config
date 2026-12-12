import { composeModules, offIn } from "../lib/compose.ts"
import { isEnabled } from "../lib/detect.ts"
import type { EntryConfig, ModuleManifest, RuleMap } from "../lib/types.ts"
import { effectUiManifest } from "../modules/effect-ui/manifest.ts"
import { effectManifest } from "../modules/effect/manifest.ts"
import { vitestManifest } from "../modules/vitest/manifest.ts"
import { withBase } from "./typescript.ts"
import type { TypescriptOptions } from "./typescript.ts"

export interface EffectOptions extends TypescriptOptions {
  /** Include the Effect UI component and test harness rules. Defaults to true. */
  readonly ui?: boolean
  /**
   * Composition roots: the entrypoints that build the runtime and run the
   * program. Run-site bans (`Effect.run*`, `ManagedRuntime.make`,
   * `ConfigProvider.from*`, `Layer.provide` at the edge) lift here.
   */
  readonly roots?: ReadonlyArray<string>
  /**
   * Files another runtime hosts, where Promises are the native currency: a
   * framework's route handlers, a React hook that bridges to Effect. The
   * async/await and raw-global bans lift here; every other Effect rule stays.
   */
  readonly promiseZones?: ReadonlyArray<string>
}

export const DEFAULT_ROOTS: ReadonlyArray<string> = [
  "**/main.{ts,mts,cts,tsx}",
  "**/bin/**",
  "**/scripts/**",
]

export const EFFECT_MODULES: ReadonlyArray<ModuleManifest> = [
  effectManifest,
  effectUiManifest,
]

/** Rules that guard run sites and wiring, lifted in composition roots. */
export const OFF_IN_ROOTS: ReadonlyArray<string> = [
  "@dahaleez/effect/no-run-outside-root",
  "@dahaleez/effect/layer-provide-composition-root-only",
  "@dahaleez/effect/no-module-level-mutable-state",
  "@dahaleez/effect/no-catch-all-cause",
  "@dahaleez/effect/no-layer-fresh",
]

/** Rules that keep Promise-land out of Effect code, lifted in Promise zones. */
export const OFF_IN_PROMISE_ZONES: ReadonlyArray<string> = [
  "@dahaleez/effect/no-run-outside-root",
  "@dahaleez/effect/no-raw-globals",
  "@dahaleez/effect/no-promise-in-effect-code",
  "@dahaleez/effect/no-abort-plumbing",
]

const VITEST_EFFECT_RULES: RuleMap = {
  "vitest/no-restricted-vi-methods": [
    "error",
    {
      mock: "Provide a test Layer instead of mocking modules.",
      doMock: "Provide a test Layer instead of mocking modules.",
      importMock: "Provide a test Layer instead of mocking modules.",
      stubEnv: "Provide config with a ConfigProvider layer.",
      stubGlobal: "Replace the service that owns the call with its test layer.",
      useFakeTimers: "Drive time with TestClock.",
      advanceTimersByTime: "Drive time with TestClock.adjust.",
      advanceTimersToNextTimer: "Drive time with TestClock.adjust.",
      runAllTimers: "Drive time with TestClock.adjust.",
      runOnlyPendingTimers: "Drive time with TestClock.adjust.",
      setSystemTime: "Set time with TestClock.setTime.",
    },
  ],
}

/**
 * Effect 4: everything in `typescript()`, plus `@dahaleez/effect` on every
 * file. Its rules fire only on Effect APIs and in files that import Effect,
 * so the same config serves a mixed codebase.
 */
export const effect = (options: EffectOptions = {}): EntryConfig => {
  const composed = composeModules(EFFECT_MODULES, { ui: options.ui })
  const vitest = isEnabled(options.vitest, vitestManifest.packages)
  return withBase(options, {
    plugins: composed.plugins,
    jsPlugins: composed.jsPlugins,
    rules: vitest
      ? { ...composed.rules, ...VITEST_EFFECT_RULES }
      : composed.rules,
    overrides: [
      ...composed.overrides,
      ...offIn(options.roots ?? DEFAULT_ROOTS, OFF_IN_ROOTS),
      ...offIn(options.promiseZones ?? [], OFF_IN_PROMISE_ZONES),
    ],
  })
}
