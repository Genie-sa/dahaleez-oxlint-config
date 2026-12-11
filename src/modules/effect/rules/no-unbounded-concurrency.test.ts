import { ruleTester } from "../../../../test/rule-tester.ts"
import { noUnboundedConcurrency } from "./no-unbounded-concurrency.ts"

const filename = "packages/core/src/x.ts"
const effect = 'import { Effect } from "effect"\n'

ruleTester("ts").run("no-unbounded-concurrency", noUnboundedConcurrency, {
  valid: [
    `${effect}export const bounded = Effect.forEach(items, run, { concurrency: 4 })`,
    `${effect}export const quoted = Effect.forEach(items, run, { "concurrency": 4 })`,
    `${effect}export const inherited = Effect.forEach(items, run, { concurrency: "inherit" })`,
    `${effect}export const fixed = Effect.all([first, second], { concurrency: "unbounded" })`,
    `${effect}export const fixedRecord = Effect.all({ first, second }, { concurrency: "unbounded" })`,
    `${effect}export const fixedItems = Effect.forEach([1, 2], run, { concurrency: "unbounded" })`,
    `${effect}const pair = [1, 2]
     export const heldItems = Effect.forEach(pair, run, { concurrency: "unbounded" })`,
    `${effect}const options = { concurrency: 4 }
     export const held = Effect.forEach(items, run, options)`,
    `${effect}let options = { concurrency: "unbounded" }
     options = { concurrency: 4 }
     export const reassigned = Effect.forEach(items, run, options)`,
    `${effect}export const runAll = (options: { concurrency: number }) => Effect.forEach(items, run, options)`,
    `${effect}const { limited } = { limited: { concurrency: 4 }, concurrency: "unbounded" }
     export const destructured = Effect.forEach(items, run, limited)`,
    `export const notEffect = forEachLimited(items, run, { concurrency: "unbounded" })`,
    `const Effect = { forEach: (...args: unknown[]) => args }
     export const shadowed = Effect.forEach(items, run, { concurrency: "unbounded" })`,
  ].map((code) => ({ code, filename })),
  invalid: [
    `${effect}export const all = Effect.forEach(items, run, { concurrency: "unbounded" })`,
    `${effect}export const quoted = Effect.forEach(items, run, { "concurrency": "unbounded" })`,
    `${effect}export const grown = Effect.all(growingEffects, { concurrency: "unbounded" })`,
    `${effect}export const spread = Effect.all([...growingEffects], { concurrency: "unbounded" })`,
    `${effect}export const spreadRecord = Effect.all({ ...growingRecord }, { concurrency: "unbounded" })`,
    `${effect}const options = { concurrency: "unbounded" } as const
     export const held = Effect.forEach(items, run, options)`,
    `${effect}const unbounded = "unbounded"
     export const heldValue = Effect.all(effects, { concurrency: unbounded })`,
    `${effect}export const dataLast = items.pipe(Effect.forEach(run, { concurrency: "unbounded" }))`,
    `import { Stream } from "effect"
     export const mapped = events.pipe(Stream.mapEffect(run, { concurrency: "unbounded" }))`,
    `import { Effect as Fx } from "effect"
     export const aliased = Fx.forEach(items, run, { concurrency: "unbounded" })`,
    `import * as E from "effect"
     export const barrel = E.Effect.all(effects, { concurrency: "unbounded" })`,
    `import { forEach } from "effect/Effect"
     export const member = forEach(items, run, { concurrency: "unbounded" })`,
  ].map((code) => ({
    code,
    filename,
    errors: [{ messageId: "unboundedConcurrency" }],
  })),
})
