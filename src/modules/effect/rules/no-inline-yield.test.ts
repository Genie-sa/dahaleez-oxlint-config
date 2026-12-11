import { ruleTester } from "../../../../test/rule-tester.ts"
import { noInlineYield } from "./no-inline-yield.ts"

const imports = 'import { Effect, Option, Result } from "effect"\n'
const errors = [{ messageId: "bindYield" }]

ruleTester().run("no-inline-yield", noInlineYield, {
  valid: [
    `${imports}Effect.gen(function* () { const user = yield* load; yield* save(user); return { user } })`,
    `${imports}Effect.gen(function* () { return yield* load })`,
    `${imports}Effect.gen(function* () { const value = ok ? yield* load : 0; return value })`,
    `${imports}Effect.gen(function* () { return { x: yield load } })`,
    `${imports}Effect.gen(function* () { function* nested() { return [yield* load] } })`,
    `${imports}const run = (Effect) => Effect.gen(function* () { return [yield* load] })`,
    'import * as Fx from "effect/Effect"\nFx.gen(function* () { const x = yield* load; return [x] })',
  ],
  invalid: [
    {
      code: `${imports}Effect.gen(function* () { return { user: yield* load } })`,
      errors,
    },
    {
      code: `${imports}Effect.fn("load")(function* () { return save(yield* load) })`,
      errors,
    },
    {
      code: `${imports}Option.gen(function* () { return [yield* item] })`,
      errors,
    },
    {
      code: `${imports}Result.gen(function* () { return new User(yield* name) })`,
      errors,
    },
    {
      code: 'import { Effect as Fx } from "effect"\nFx.gen(function* () { return { ids: ok ? yield* load : [] } })',
      errors,
    },
    {
      code: 'import { gen } from "effect/Effect"\ngen(function* () { return `id: ${yield* id}` })',
      errors,
    },
  ],
})
