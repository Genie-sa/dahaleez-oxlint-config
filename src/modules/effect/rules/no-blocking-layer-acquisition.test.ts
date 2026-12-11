import { ruleTester } from "../../../../test/rule-tester.ts"
import { noBlockingLayerAcquisition } from "./no-blocking-layer-acquisition.ts"

const filename = "packages/core/src/x.ts"
const imports = 'import { Effect, Layer, Schedule, Stream } from "effect"\n'

const blocking = (output: string) => [
  { messageId: "blocking", suggestions: [{ messageId: "forkScoped", output }] },
]

const inLayer = (statement: string): string =>
  `${imports}export const layer = Layer.effect(Service, Effect.gen(function* () { ${statement} }))`

ruleTester("ts").run(
  "no-blocking-layer-acquisition",
  noBlockingLayerAcquisition,
  {
    valid: [
      inLayer(
        "yield* Stream.runForEach(events, handle).pipe(Effect.forkScoped)"
      ),
      `import { Effect, FiberSet, Layer, Stream } from "effect"
       export const layer = Layer.effectDiscard(Effect.gen(function* () {
         const fibers = yield* FiberSet.make()
         yield* FiberSet.run(fibers, Stream.runDrain(ticks))
       }))`,
      inLayer(
        "const db = yield* Database\n return Repo.of({ poll: () => Effect.forever(db.ping) })"
      ),
      `import { Effect, FiberMap, Layer, Stream } from "effect"
       export const layer = Layer.effectDiscard(Effect.gen(function* () {
         const fibers = yield* FiberMap.make<string>()
         yield* Stream.runDrain(ticks).pipe(FiberMap.run(fibers, "ticks"))
       }))`,
      inLayer(
        'yield* Effect.forkIn(sweep.pipe(Effect.repeat(Schedule.spaced("1 minute"))), scope)'
      ),
      inLayer(
        'yield* sweep.pipe(Effect.repeat(Schedule.spaced("1 second").pipe(Schedule.upTo({ times: 3 }))))'
      ),
      inLayer(
        'yield* warmUp.pipe(Effect.repeat({ times: 2 }), Effect.retry(Schedule.spaced("1 second")))'
      ),
      inLayer(
        'yield* sweep.pipe(Effect.repeat({ schedule: Schedule.spaced("1 second"), times: 5 }))'
      ),
      inLayer("yield* Effect.addFinalizer(() => Stream.runDrain(flush))"),
      inLayer("const rows = yield* Stream.runCollect(changes)"),
      inLayer("return yield* Stream.run(changes, sink)"),
      inLayer("yield* Stream.runForEach(Stream.make(1, 2, 3), handle)"),
      inLayer("yield* Stream.runDrain(Stream.fromIterable(seed))"),
      inLayer(
        "yield* Stream.fromQueue(queue).pipe(Stream.take(3), Stream.runDrain)"
      ),
      inLayer(
        'yield* Stream.runForEach(Stream.tick("1 second").pipe(Stream.interruptWhen(done)), handle)'
      ),
      inLayer(
        "const seed = Stream.make(1, 2)\n yield* seed.pipe(Stream.map(f), Stream.runForEach(handle))"
      ),
      `${imports}export const program = Effect.gen(function* () { yield* Stream.runForEach(events, handle) })`,
      `${imports}export const layer = Layer.effectDiscard(Effect.gen(function* () { yield* Stream.runDrain(ticks) }).pipe(Effect.forkScoped))`,
      `import { Effect, Layer } from "effect"
       const Stream = { runForEach: (s: unknown, f: unknown) => Effect.succeed([s, f]) }
       export const layer = Layer.effectDiscard(Effect.gen(function* () { yield* Stream.runForEach(events, handle) }))`,
    ].map((code) => ({ code, filename })),
    invalid: [
      {
        code: `import { Effect, Layer, Stream } from "effect"
               export const layer = Layer.effectDiscard(Effect.gen(function* () {
                 yield* Stream.runForEach(events, handle)
               }))`,
        errors: blocking(`import { Effect, Layer, Stream } from "effect"
               export const layer = Layer.effectDiscard(Effect.gen(function* () {
                 yield* Effect.forkScoped(Stream.runForEach(events, handle))
               }))`),
      },
      {
        code: `import { Effect, Layer, Schedule } from "effect"
               export const layer = Layer.effectDiscard(Effect.gen(function* () {
                 yield* sweep.pipe(Effect.repeat(Schedule.spaced("1 minute")))
               }))`,
        errors: blocking(`import { Effect, Layer, Schedule } from "effect"
               export const layer = Layer.effectDiscard(Effect.gen(function* () {
                 yield* sweep.pipe(Effect.repeat(Schedule.spaced("1 minute")), Effect.forkScoped)
               }))`),
      },
      {
        code: `import { Effect, Layer } from "effect"
               export const layer = Layer.effectDiscard(Effect.forever(heartbeat))`,
        errors: blocking(`import { Effect, Layer } from "effect"
               export const layer = Layer.effectDiscard(Effect.forkScoped(Effect.forever(heartbeat)))`),
      },
      {
        code: `import { Effect, Layer, pipe } from "effect"
               export const layer = Layer.effectDiscard(pipe(heartbeat, Effect.forever))`,
        errors: blocking(`import { Effect, Layer, pipe } from "effect"
               export const layer = Layer.effectDiscard(pipe(heartbeat, Effect.forever, Effect.forkScoped))`),
      },
      ...[
        "yield* Effect.never",
        "yield* heartbeat.pipe(Effect.forever)",
        "yield* Effect.repeat(sweep, Schedule.forever)",
        'yield* sweep.pipe(Effect.repeat({ schedule: Schedule.spaced("1 minute") }))',
        'yield* sweep.pipe(Effect.repeat(Schedule.fixed("1 minute").pipe(Schedule.jittered)))',
        'yield* sweep.pipe(Effect.repeat(Schedule.cron("0 * * * *")))',
        "const rows = yield* Stream.runCollect(Stream.fromQueue(queue))",
        "return yield* Stream.fromPubSub(events).pipe(Stream.map(f), Stream.runFold(() => 0, add))",
        'const ticks = Stream.tick("1 second")\n yield* Stream.runCollect(ticks)',
        "yield* Stream.runForEach(Stream.make(1).pipe(Stream.forever), handle)",
        'yield* Stream.runDrain(ticks).pipe(Effect.withSpan("ticks"))',
        "if (enabled) { yield* Stream.runDrain(ticks) }",
        "try { yield* Effect.never } finally { yield* Effect.log(1) }",
      ].map((statement) => ({
        code: inLayer(statement),
        errors: [{ messageId: "blocking" }],
      })),
      {
        code: inLayer(
          "yield* Stream.runDrain(ticks).pipe(Effect.forkScoped, Effect.forever)"
        ),
        errors: [{ messageId: "blocking", suggestions: [] }],
      },
      {
        code: `import { Effect, Layer, Stream } from "effect"
               export const layer = Layer.effect(Service)(Effect.fn("Service.make")(function* () { yield* Stream.runDrain(ticks) })())`,
        errors: [{ messageId: "blocking" }],
      },
      {
        code: `import { Effect, Layer, Stream } from "effect"
               export const layer = Layer.effectContext(Effect.gen({ self: config }, function* () { yield* Stream.runDrain(ticks) }))`,
        errors: [{ messageId: "blocking" }],
      },
      {
        code: `import { Effect as Fx, Layer as L, Stream as S } from "effect"
               export const layer = L.effectDiscard(Fx.gen(function* () { yield* S.runForEach(events, handle) }))`,
        errors:
          blocking(`import { Effect as Fx, Layer as L, Stream as S } from "effect"
               export const layer = L.effectDiscard(Fx.gen(function* () { yield* Fx.forkScoped(S.runForEach(events, handle)) }))`),
      },
      {
        code: `import { Effect, Layer, Stream } from "effect"
               export const layer = Layer.effectDiscard(Effect.gen(function* () { yield* Stream.runDrain(ticks) }).pipe(Effect.annotateLogs({ service: "ticks" })))`,
        errors: [{ messageId: "blocking" }],
      },
      {
        code: `import * as E from "effect"
               export const layer = E.Layer.effectDiscard(E.Effect.gen(function* () { yield* E.Stream.runDrain(ticks) }))`,
        errors: blocking(`import * as E from "effect"
               export const layer = E.Layer.effectDiscard(E.Effect.gen(function* () { yield* E.Effect.forkScoped(E.Stream.runDrain(ticks)) }))`),
      },
      {
        name: "blocking work held in a chain of same-file consts",
        code: `import { Effect, Layer, Schedule } from "effect"
               const every = Schedule.spaced("1 minute")
               const sweep = sync.pipe(Effect.repeat(every))
               const refresh = sweep
               export const layer = Layer.effectDiscard(refresh)
               export const yielded = Layer.effectDiscard(Effect.gen(function* () { yield* refresh }))`,
        errors: [
          ...blocking(`import { Effect, Layer, Schedule } from "effect"
               const every = Schedule.spaced("1 minute")
               const sweep = sync.pipe(Effect.repeat(every))
               const refresh = sweep
               export const layer = Layer.effectDiscard(Effect.forkScoped(refresh))
               export const yielded = Layer.effectDiscard(Effect.gen(function* () { yield* refresh }))`),
          ...blocking(`import { Effect, Layer, Schedule } from "effect"
               const every = Schedule.spaced("1 minute")
               const sweep = sync.pipe(Effect.repeat(every))
               const refresh = sweep
               export const layer = Layer.effectDiscard(refresh)
               export const yielded = Layer.effectDiscard(Effect.gen(function* () { yield* Effect.forkScoped(refresh) }))`),
        ],
      },
    ].map((test) => ({ ...test, filename })),
  }
)
