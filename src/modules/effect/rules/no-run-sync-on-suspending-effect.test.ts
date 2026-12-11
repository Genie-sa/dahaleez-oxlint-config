import { ruleTester } from "../../../../test/rule-tester.ts"
import { noRunSyncOnSuspendingEffect } from "./no-run-sync-on-suspending-effect.ts"

const filename = "packages/core/src/x.ts"

ruleTester("ts").run(
  "no-run-sync-on-suspending-effect",
  noRunSyncOnSuspendingEffect,
  {
    valid: [
      `import { Effect } from "effect"
export const synchronous = Effect.runSync(Effect.succeed(3))`,
      `import { Effect } from "effect"
export const immediateCallback = Effect.runSync(
  Effect.callback<number>((resume) => resume(Effect.succeed(5)))
)`,
      `import { Duration, Effect } from "effect"
import { sleep } from "effect/Effect"
declare const millis: number
export const unproven = [
  Effect.runSync(sleep(0)),
  Effect.runSync(sleep("0 millis")),
  Effect.runSync(sleep("0.0000001 millis")),
  Effect.runSync(sleep(millis)),
  Effect.runSync(sleep(Duration.seconds(0))),
  Effect.runSync(sleep(Duration.zero)),
]`,
      `import { Effect } from "effect"
export const yielded = Effect.runSync(Effect.yieldNow)`,
      `import { Effect } from "effect"
export const asyncRunner = Effect.runPromise(Effect.promise(() => Promise.resolve(1)))`,
      `import { Effect } from "effect"
export const lazy = Effect.runSync(Effect.gen(function* () {
  const later = () => Effect.sleep("1 second")
  return yield* Effect.succeed(later)
}))`,
      `import { Effect } from "effect"
const EffectLookalike = { promise: () => Effect.succeed(6), runSync: <A>(value: A) => value }
export const lookalike = EffectLookalike.runSync(EffectLookalike.promise())`,
      `import { Effect } from "effect"
const runtime = makeRuntime()
export const notManaged = runtime.runSync(Effect.never)`,
      `const Effect = { runSync: (e: unknown) => e, never: 0 }
export const shadowed = Effect.runSync(Effect.never)`,
    ].map((code) => ({ code, filename })),
    invalid: [
      {
        code: `import { Effect } from "effect"
export const promiseAtSyncBoundary = Effect.runSync(Effect.promise(() => Promise.resolve(1)))`,
        errors: [
          {
            messageId: "syncRunOnSuspending",
            data: { runner: "Effect.runSync" },
          },
        ],
      },
      {
        code: `import { Effect, ManagedRuntime } from "effect"
const runtime = ManagedRuntime.make(Live)
export const viaRuntime = runtime.runSyncExit(Effect.never)`,
        errors: [
          {
            messageId: "syncRunOnSuspending",
            data: { runner: "runtime.runSyncExit" },
          },
        ],
      },
      ...[
        `import { Effect } from "effect"
const inner = Effect.promise(() => Promise.resolve(3))
const unknownEffect = inner
export const indirect = Effect.runSync(unknownEffect)`,
        `import { runSyncExit, sleep } from "effect/Effect"
export const sleepAtSyncBoundary = runSyncExit(sleep("1 millis"))`,
        `import { Effect } from "effect"
export const decimal = Effect.runSync(Effect.sleep("1.5 seconds"))`,
        `import { Duration, Effect } from "effect"
export const viaDuration = Effect.runSync(Effect.sleep(Duration.seconds(1)))`,
        `import { Duration, Effect } from "effect"
export const forever = Effect.runSync(Effect.sleep(Duration.infinity))`,
        `import { Effect } from "effect"
import { tryPromise } from "effect/Effect"
export const tryPromiseAtSyncBoundary = Effect.runSync(tryPromise(() => Promise.resolve(2)))`,
        `import { Effect } from "effect"
import { runSyncExit } from "effect/Effect"
export const neverAtSyncBoundary = runSyncExit(Effect.never)`,
        `import { Effect as Fx } from "effect"
export const aliased = Fx.runSync(Fx.sleep(5))`,
        `import * as E from "effect"
export const barrel = E.Effect.runSync(E.Effect.sleep(1n))`,
        `import { Effect } from "effect"
export const forever = Effect.runSync(Effect.sleep("Infinity"))`,
        `import { Effect } from "effect"
export const piped = Effect.runSync(Effect.promise(() => load()).pipe(Effect.map((n) => n + 1)))`,
        `import { Effect } from "effect"
export const generated = Effect.runSync(Effect.gen(function* () {
  if (cold) { yield* Effect.sleep("10 millis") }
  return 1
}))`,
        `import { Effect } from "effect"
export const withServices = Effect.runSyncWith(services)(Effect.never)`,
      ].map((code) => ({
        code,
        errors: [{ messageId: "syncRunOnSuspending" }],
      })),
    ].map((test) => ({ ...test, filename })),
  }
)
