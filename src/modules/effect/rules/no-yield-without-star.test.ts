import { ruleTester } from "../../../../test/rule-tester.ts"
import { noYieldWithoutStar } from "./no-yield-without-star.ts"

const imports = 'import { Effect, Option, Result } from "effect"\n'
const errors = [{ messageId: "noYieldWithoutStar" }]

ruleTester().run("no-yield-without-star", noYieldWithoutStar, {
  valid: [
    `${imports}export const program = Effect.gen(function* () { const user = yield* loadUser; return user })\n`,
    `${imports}export function* ids() { yield 1; yield 2 }\n`,
    `${imports}export const program = Effect.gen(function* () { const ids = function* () { yield 1 }; return [...ids()] })\n`,
    `${imports}export const program = Effect.sync(function* () { yield 1 })\n`,
    "const Effect = { gen: (body: unknown) => body }\nexport const program = Effect.gen(function* () { yield loadUser })\n",
    `${imports}export const values = [1].map(function* (value) { yield value })\n`,
  ],
  invalid: [
    {
      code: `${imports}export const program = Effect.gen(function* () { const user = yield loadUser; return user })\n`,
      output: `${imports}export const program = Effect.gen(function* () { const user = yield* loadUser; return user })\n`,
      errors,
    },
    {
      code: `${imports}export const program = Effect.gen({ self: this }, function* () { yield Effect.log("x") })\n`,
      output: `${imports}export const program = Effect.gen({ self: this }, function* () { yield* Effect.log("x") })\n`,
      errors,
    },
    {
      code: `${imports}export const load = Effect.fn("load")(function* (id: string) { yield Effect.log(id) })\n`,
      output: `${imports}export const load = Effect.fn("load")(function* (id: string) { yield* Effect.log(id) })\n`,
      errors,
    },
    {
      code: `${imports}export const load = Effect.fn(function* (id: string) { yield Effect.log(id) })\n`,
      output: `${imports}export const load = Effect.fn(function* (id: string) { yield* Effect.log(id) })\n`,
      errors,
    },
    {
      code: 'import { Effect as Fx } from "effect"\nexport const program = Fx.gen(function* () { yield loadUser })\n',
      output:
        'import { Effect as Fx } from "effect"\nexport const program = Fx.gen(function* () { yield* loadUser })\n',
      errors,
    },
    {
      code: 'import * as E from "effect"\nexport const program = E.Effect.gen(function* () { yield })\n',
      output: null,
      errors,
    },
    {
      code: `${imports}export const value = Option.gen(function* () { return (yield Option.some(1)) + 1 })\n`,
      output: `${imports}export const value = Option.gen(function* () { return (yield* Option.some(1)) + 1 })\n`,
      errors,
    },
    {
      code: `${imports}export const value = Result.gen(function* () { yield Result.succeed(1) })\n`,
      output: `${imports}export const value = Result.gen(function* () { yield* Result.succeed(1) })\n`,
      errors,
    },
  ],
})
