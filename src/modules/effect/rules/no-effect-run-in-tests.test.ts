import { ruleTester } from "../../../../test/rule-tester.ts"
import { noEffectRunInTests } from "./no-effect-run-in-tests.ts"

const filename = "packages/core/src/x.test.ts"
const vitest = 'import { expect } from "vitest"\n'
const runtime = `import { Effect, ManagedRuntime } from "effect"
declare const runtime: ManagedRuntime.ManagedRuntime<never, never>
`

ruleTester("ts").run("no-effect-run-in-tests", noEffectRunInTests, {
  valid: [
    `import { it } from "@effect/vitest"
     import { Effect } from "effect"
     it.effect("adds", () => Effect.gen(function* () { yield* Effect.succeed(1) }))`,
    `import { it } from "@effect/vitest"
     import { Layer } from "effect"
     it.layer(Layer.empty)("suite", (it) => { it.effect("t", () => work) })`,
    `import { Effect } from "effect"
     export const built = Effect.map(Effect.succeed(1), (value) => value + 1)`,
    `${runtime}export const named = { runPromise: 1 }`,
    `${runtime}export const read = (settings: { runPromiseTimeout: number }) => settings.runPromiseTimeout`,
    `${runtime}let mutable = "runPromise"
     export const reassignable = (r: Record<string, unknown>) => r[mutable]`,
    `${runtime}export const notARunner = (settings: Record<string, number>) => settings["runPromiseTimeout"]`,
    `const ManagedRuntime = { make: (layer: unknown) => layer }
     export const local = ManagedRuntime.make(1)`,
    `const runPromise = (n: number) => n
     export const local = runPromise(1)`,
    `const Effect = { runPromise: (n: number) => n }
     export const shadowed = Effect.runPromise(1)`,
    `class Runner { static runSync(n: number) { return n } }
     export const stub = Runner.runSync(1)`,
    `import { Stream } from "effect"
     export const stream = Stream.runCollect(Stream.make(1))`,
  ]
    .map((code) => `${vitest}${code}`)
    .concat([
      `import * as Effect from "effect/Effect"
     export const untested = Effect.runPromise(Effect.succeed(1))`,
      `${runtime}export const untestedRuntime = runtime.runPromise(Effect.void)`,
      `import { Effect, ManagedRuntime } from "effect"
     export const untestedMake = ManagedRuntime.make(layer)`,
    ])
    .map((code) => ({ code, filename })),
  invalid: [
    {
      code: `import * as Effect from "effect/Effect"
     export const promise = Effect.runPromise(Effect.succeed(1))`,
      data: "Effect.runPromise",
    },
    {
      code: `import { Effect as Fx } from "effect"
     export const exit = Fx.runSyncExit(Fx.succeed(1))`,
      data: "Effect.runSyncExit",
    },
    {
      code: `import * as E from "effect"
     export const piped = E.Effect.succeed(1).pipe(E.Effect.runPromiseExit)`,
      data: "Effect.runPromiseExit",
    },
    {
      code: `import { ManagedRuntime as Runtime, Layer } from "effect"
     export const made = Runtime.make(Layer.empty)`,
      data: "ManagedRuntime.make",
    },
    {
      code: `import { runPromise, succeed } from "effect/Effect"
     export const member = runPromise(succeed(1))`,
      data: "Effect.runPromise",
    },
    {
      code: `import { runFork } from "effect/Effect"
     export const held = runFork`,
      data: "Effect.runFork",
    },
    {
      code: `import { make } from "effect/ManagedRuntime"
     import { Layer } from "effect"
     export const member = make(Layer.empty)`,
      data: "ManagedRuntime.make",
    },
    {
      code: `${runtime}export const direct = runtime.runPromise(Effect.succeed("work"))`,
      data: "runtime.runPromise",
    },
    {
      code: `import { Effect } from "effect"
     import { appRuntime } from "../src/runtime.ts"
     export const imported = appRuntime.runPromise(Effect.void)`,
      data: "appRuntime.runPromise",
    },
    {
      code: `${runtime}declare const ui: { clientRuntime: typeof runtime }
     export const nested = ui.clientRuntime.runPromiseExit(Effect.void)`,
      data: "clientRuntime.runPromiseExit",
    },
    {
      code: `${runtime}export const passed = Effect.succeed("work").pipe(runtime.runPromise)`,
      data: "runtime.runPromise",
    },
    {
      code: `${runtime}const runPromise = "runPromise"
     export const viaConst = runtime[runPromise](Effect.void)`,
      data: "runtime.runPromise",
    },
    {
      code: `${runtime}export const viaLiteral = runtime["runPromiseExit"](Effect.void)`,
      data: "runtime.runPromiseExit",
    },
    {
      code: `${runtime}const method = "runSync" as const
     export const viaAsConst = runtime[method](Effect.void)`,
      data: "runtime.runSync",
    },
    {
      code: `${runtime}export const viaTemplate = runtime[\`runFork\`](Effect.void)`,
      data: "runtime.runFork",
    },
    {
      code: `import { Effect } from "effect"
     export const param = (rt: { runSync: (e: unknown) => unknown }) => rt.runSync(Effect.void)`,
      data: "rt.runSync",
    },
    {
      code: `import { it } from "@effect/vitest"
     import { Effect } from "effect"
     it("runs", () => Effect.runSync(Effect.void))`,
      data: "Effect.runSync",
      gated: true,
    },
    {
      code: `import type { TestContext } from "vitest"
     import { Effect } from "effect"
     export const typed = (_: TestContext) => Effect.runPromise(Effect.void)`,
      data: "Effect.runPromise",
      gated: true,
    },
  ].map(({ code, data, gated }) => ({
    code: gated === true ? code : `${vitest}${code}`,
    filename,
    errors: [{ messageId: "manualRun", data: { runner: data } }],
  })),
})
