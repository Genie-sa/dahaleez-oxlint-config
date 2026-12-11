import { ruleTester } from "../../../../test/rule-tester.ts"
import { noSequentialEffectAll } from "./no-sequential-effect-all.ts"

const filename = "packages/core/src/x.ts"
const effect = 'import { Effect } from "effect"\n'

ruleTester("ts").run("no-sequential-effect-all", noSequentialEffectAll, {
  valid: [
    `${effect}export const aggregated = Effect.all([first, second], { concurrency: 1 })`,
    `${effect}export const collected = Effect.all([first, second])`,
    `${effect}export const parallel = Effect.all([first, second], { concurrency: 4, discard: true })`,
    `${effect}export const parallelVoid = Effect.all([first, second], { concurrency: 2 }).pipe(Effect.asVoid)`,
    `${effect}export const record = Effect.all({ first, second }, { concurrency: 1, discard: true })`,
    `${effect}export const grown = Effect.all(effects, { discard: true })`,
    `${effect}export const overridden = Effect.all([first, second], { concurrency: 1, discard: true, concurrency: 2 })`,
    `${effect}export const mapped = Effect.all([first, second], { concurrency: 1 }).pipe(Effect.map(sum))`,
    `${effect}export const run = (options: { concurrency: number; discard: true }) => Effect.all([first, second], options)`,
    `${effect}export const spread = Effect.all([first, second], { ...options, discard: true })`,
    `${effect}export const wrapped = Effect.map(Effect.all([first, second]), sum)`,
    `const Effect = { all: (steps: unknown[], options: unknown) => [steps, options] }
     export const shadowed = Effect.all([first], { concurrency: 1, discard: true })`,
  ].map((code) => ({ code, filename })),
  invalid: [
    `${effect}export const discarded = Effect.all([first, second], { concurrency: 1, discard: true })`,
    `${effect}export const defaulted = Effect.all([first, second], { discard: true })`,
    `${effect}export const voided = Effect.all([first, second]).pipe(Effect.asVoid)`,
    `${effect}export const chained = Effect.all([first, second]).pipe(Effect.withSpan("steps")).pipe(Effect.asVoid)`,
    `${effect}export const wrapped = Effect.asVoid(Effect.all([first, second], { concurrency: 1 }))`,
    `import { Effect, pipe } from "effect"
     export const piped = pipe(Effect.all([first, second]), Effect.asVoid)`,
    `${effect}const options = { concurrency: 1, discard: true } as const
     export const held = Effect.all([first, second], options)`,
    `${effect}const steps = [first, second]
     export const heldSteps = Effect.all(steps, { discard: true })`,
    `import { Effect as Fx } from "effect"
     export const aliased = Fx.all([first, second], { concurrency: 1 }).pipe(Fx.asVoid)`,
    `import * as Effect from "effect/Effect"
     export const quoted = Effect.all([first], { "concurrency": 1, "discard": true })`,
    `import * as E from "effect"
     export const barrel = E.Effect.all([first, second], { discard: true })`,
    `import { all } from "effect/Effect"
     export const member = all([first, second], { concurrency: 1, discard: true })`,
  ].map((code) => ({
    code,
    filename,
    errors: [{ messageId: "sequentialAll" }],
  })),
})
