import { ruleTester } from "../../../../test/rule-tester.ts"
import { noRunCollectOnUnboundedStream } from "./no-run-collect-on-unbounded-stream.ts"

const filename = "packages/core/src/x.ts"
const stream = 'import { Schedule, Stream } from "effect"\n'
const errors = [{ messageId: "unbounded" }]

ruleTester("ts").run(
  "no-run-collect-on-unbounded-stream",
  noRunCollectOnUnboundedStream,
  {
    valid: [
      `${stream}export const finite = Stream.fromIterable([1, 2, 3]).pipe(Stream.runCollect)`,
      `${stream}export const taken = Stream.fromQueue(queue).pipe(Stream.take(3), Stream.runCollect)`,
      `${stream}export const each = Stream.runForEach(Stream.fromPubSub(pubsub), handle)`,
      `${stream}export const drained = Stream.fromQueue(queue).pipe(Stream.runDrain)`,
      `${stream}export const head = Stream.tick("1 second").pipe(Stream.runHead)`,
      `${stream}export const takenInside = Stream.runCollect(Stream.fromQueue(queue).pipe(Stream.take(10)))`,
      `${stream}export const interrupted = Stream.fromQueue(queue).pipe(Stream.map(read), Stream.interruptWhen(done), Stream.runCollect)`,
      `${stream}export const takenFirst = Stream.runCollect(Stream.take(Stream.fromQueue(queue), 5))`,
      `${stream}export const recurs = Stream.repeat(Stream.make(1), Schedule.recurs(3)).pipe(Stream.runCollect)`,
      `${stream}export const piped = Stream.make(1).pipe(Stream.repeat(Schedule.spaced("1 second").pipe(Schedule.upTo({ times: 3 }))), Stream.runCollect)`,
      `${stream}export const scheduled = Stream.runCollect(Stream.fromSchedule(Schedule.recurs(5)))`,
      `${stream}export const chained = Stream.fromQueue(queue).pipe(Stream.take(1), Stream.runCollect).pipe(Effect.timeout("1 second"))`,
      `const Stream = { runCollect: (s: unknown) => s, fromQueue: (q: unknown) => q }
     export const shadowed = Stream.runCollect(Stream.fromQueue(queue))`,
    ].map((code) => ({ code, filename })),
    invalid: [
      `${stream}export const mapped = Stream.fromQueue(queue).pipe(Stream.map((n: number) => n * 2), Stream.runCollect)`,
      `${stream}export const ticks = Stream.runCollect(Stream.tick("1 second"))`,
      `${stream}export const folded = Stream.fromPubSub(events).pipe(Stream.runFold(() => 0, (n: number) => n + 1))`,
      `${stream}export const mappedInside = Stream.runCollect(Stream.fromQueue(queue).pipe(Stream.map(read)))`,
      `${stream}export const dataFirst = Stream.runCollect(Stream.map(Stream.fromQueue(queue), read))`,
      `${stream}export const never = Stream.runCollect(Stream.never)`,
      `${stream}export const forever = Stream.runCollect(Stream.forever(Stream.make(1)))`,
      `${stream}export const foreverStage = Stream.make(1).pipe(Stream.forever, Stream.runCollect)`,
      `${stream}export const spaced = Stream.runCollect(Stream.fromSchedule(Schedule.spaced("1 second")))`,
      `${stream}export const repeated = Stream.make(1).pipe(Stream.repeat(Schedule.spaced("1 second")), Stream.runCollect)`,
      `${stream}export const iterated = Stream.runSum(Stream.iterate(1, (n) => n + 1))`,
      `import { Stream, pipe } from "effect"
     export const piped = pipe(Stream.fromQueue(queue), Stream.map(read), Stream.runCollect)`,
      `${stream}const ticks = Stream.tick("1 second")
     export const held = Stream.runCollect(ticks)`,
      `${stream}const ticks = Stream.tick("1 second")
     const mapped = ticks.pipe(Stream.map(read))
     export const deep = mapped.pipe(Stream.runLast)`,
      `${stream}export const chained = Stream.fromQueue(queue).pipe(Stream.runCollect).pipe(Effect.map(sum))`,
      `import { Stream as S } from "effect"
     export const aliased = S.repeat(S.make(1), schedule).pipe(S.runCollect)`,
      `import * as E from "effect"
     export const barrel = E.Stream.runCount(E.Stream.fromPubSubTake(pubsub))`,
      `import { fromQueue, runLast } from "effect/Stream"
     export const members = runLast(fromQueue(queue))`,
    ].map((code) => ({ code, filename, errors })),
  }
)
