import { ruleTester } from "../../../../test/rule-tester.ts"
import { noRealSleepInEffectTests } from "./no-real-sleep-in-effect-tests.ts"

const filename = "packages/core/src/lease.test.ts"
const it = 'import { it } from "@effect/vitest"\n'
const hang = [{ messageId: "testClockHang" }]
const live = [{ messageId: "liveSleep" }]

ruleTester("ts").run(
  "no-real-sleep-in-effect-tests",
  noRealSleepInEffectTests,
  {
    valid: [
      {
        code: `${it}import { Effect, Fiber } from "effect"
     import { TestClock } from "effect/testing"
     it.effect("expires", () => Effect.gen(function* () {
       const fiber = yield* Effect.forkChild(Effect.sleep("1 minute"))
       yield* TestClock.adjust("1 minute")
       yield* Fiber.join(fiber)
     }))`,
      },
      {
        code: `${it}import { Effect, Fiber } from "effect"
     import * as TestClock from "effect/testing/TestClock"
     it.effect("set", () => Effect.gen(function* () {
       const fiber = yield* Effect.forkChild(Effect.sleep("1 minute"))
       yield* TestClock.setTime(60_000)
       yield* Fiber.join(fiber)
     }))`,
      },
      {
        code: `${it}import { Effect } from "effect"
     it.effect("pure", () => Effect.gen(function* () { yield* Effect.succeed(1) }))`,
      },
      {
        code: `${it}import { Effect } from "effect"
     it.live("real time", () => Effect.sleep("10 millis"))`,
        options: [{ allowLive: true }],
      },
      {
        code: `${it}import { Effect } from "effect"
     import { TestClock } from "effect/testing"
     it.effect("live clock", () => TestClock.withLive(Effect.sleep("10 millis")))`,
        options: [{ allowLive: true }],
      },
      {
        code: `${it}import { Effect } from "effect"
     export const slow = Effect.sleep("1 second")`,
      },
      {
        code: `import { it } from "vitest"
     import { Effect } from "effect"
     it.effect("not effect vitest", () => Effect.sleep("1 second"))`,
      },
      {
        code: `${it}const Effect = { sleep: (duration: string) => duration }
     it.effect("shadowed", () => Effect.sleep("1 second"))`,
      },
      {
        code: `${it}import { Effect } from "effect"
     export const helper = () => Effect.sleep("1 second")`,
      },
    ].map((test) => ({ ...test, filename })),
    invalid: [
      {
        code: `${it}import { Effect } from "effect"
     it.layer(TestLayer)("suite", (it) => {
       it.layer(InnerLayer)("nested", (it) => {
         it.effect("t", () => Effect.sleep("1 second"))
       })
     })`,
        errors: hang,
      },
      {
        code: `${it}import { Effect } from "effect"
     it.effect("hangs", () => Effect.gen(function* () { yield* Effect.sleep("1 second") }))`,
        errors: hang,
      },
      {
        code: `${it}import { Effect } from "effect"
     import { TestClock } from "effect/testing"
     it.effect("live only", () => Effect.gen(function* () {
       yield* TestClock.withLive(Effect.sleep("1 second"))
     }))`,
        errors: live,
      },
      {
        code: `${it}import { Effect } from "effect"
     import { TestClock } from "effect/testing"
     it.effect("read only", () => Effect.gen(function* () {
       yield* TestClock.make()
       yield* Effect.sleep("1 second")
     }))`,
        errors: hang,
      },
      {
        code: `${it}import { Effect } from "effect"
     it.live("slow", () => Effect.sleep("200 millis"))`,
        errors: live,
      },
      {
        code: `import { layer } from "@effect/vitest"
     import { Effect } from "effect"
     layer(TestLayer)("suite", (it) => {
       it.effect("t", () => work.pipe(Effect.timeout("5 seconds")))
     })`,
        errors: hang,
      },
      {
        code: `${it}import { Effect, Schedule } from "effect"
     it.effect.each([1, 2])("retries %s", () =>
       work.pipe(Effect.retry(Schedule.spaced("1 second"))))`,
        errors: hang,
      },
      {
        code: `${it}import { Stream } from "effect"
     it.effect.skip("ticks", () => Stream.runDrain(Stream.tick("1 second")))`,
        errors: hang,
      },
      {
        code: `${it}import { Stream } from "effect"
     it.effect("debounced", () => Stream.runDrain(events.pipe(Stream.debounce("1 second"))))`,
        errors: hang,
      },
      {
        code: `import { it as test } from "@effect/vitest"
     import { Effect as Fx } from "effect"
     test.effect("aliased", () => Fx.sleep("1 second"))`,
        errors: hang,
      },
      {
        code: `import * as V from "@effect/vitest"
     import * as E from "effect"
     V.it.live("namespaced", () => E.Effect.delay(work, "1 second"))`,
        errors: live,
      },
      {
        code: `${it}import { sleep } from "effect/Effect"
     const body = () => sleep("1 second")
     it.effect("by reference", body)`,
        errors: hang,
      },
      {
        code: `${it}import { Effect } from "effect"
     function body() { return Effect.sleep("1 second") }
     it.live("declared", body)`,
        errors: live,
      },
    ].map((test) => ({ ...test, filename })),
  }
)
