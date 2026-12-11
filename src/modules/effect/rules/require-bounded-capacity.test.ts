import { ruleTester } from "../../../../test/rule-tester.ts"
import { requireBoundedCapacity } from "./require-bounded-capacity.ts"

const filename = "packages/core/src/x.ts"

ruleTester("ts").run("require-bounded-capacity", requireBoundedCapacity, {
  valid: [
    `import { Queue } from "effect"
     export const q = Queue.bounded<number>(100)`,
    `import { Queue } from "effect"
     export const q = Queue.sliding<number>(100)`,
    `import { Stream } from "effect"
     export const s = events.pipe(Stream.buffer({ capacity: 64 }))`,
    `import { Stream } from "effect"
     const options = { capacity: 64 }
     export const s = events.pipe(Stream.buffer(options))`,
    `import { Effect } from "effect"
     export const all = Effect.forEach(ids, load, { concurrency: "unbounded" })`,
    `const Queue = { unbounded: () => [] }
     export const q = Queue.unbounded()`,
    `const Stream = { buffer: (options: object) => options }
     export const s = Stream.buffer({ capacity: "unbounded" })`,
    `export const pool = makePool({ capacity: "unbounded" })`,
  ].map((code) => ({ code, filename })),
  invalid: [
    {
      code: `import { Queue } from "effect"
             export const q = Queue.unbounded<number>()`,
      errors: [{ messageId: "unboundedQueue" }],
    },
    {
      code: `import { PubSub as Hub } from "effect"
             export const hub = Hub.unbounded<string>()`,
      errors: [{ messageId: "unboundedQueue" }],
    },
    {
      code: `import * as E from "effect"
             export const q = E.TxQueue.unbounded<number>()`,
      errors: [{ messageId: "unboundedQueue" }],
    },
    {
      code: `import { unbounded } from "effect/TxPubSub"
             export const hub = unbounded<string>()`,
      errors: [{ messageId: "unboundedQueue" }],
    },
    {
      code: `import { Stream } from "effect"
             export const s = events.pipe(Stream.buffer({ capacity: "unbounded" }))`,
      errors: [{ messageId: "unboundedOption" }],
    },
    {
      code: `import { Stream } from "effect"
             const options = { capacity: "unbounded" } as const
             export const s = events.pipe(Stream.buffer(options))`,
      errors: [{ messageId: "unboundedOption" }],
    },
  ].map((test) => ({ ...test, filename })),
})
