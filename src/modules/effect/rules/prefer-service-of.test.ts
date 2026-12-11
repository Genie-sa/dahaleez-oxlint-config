import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferServiceOf } from "./prefer-service-of.ts"

const filename = "packages/core/src/x.ts"
const effect = 'import { Effect, Layer } from "effect"\n'

const serviceOf = (output: string) => [
  { messageId: "serviceOf", suggestions: [{ messageId: "wrapInOf", output }] },
]

ruleTester("ts").run("prefer-service-of", preferServiceOf, {
  valid: [
    `${effect}export const checked = Layer.succeed(Jobs, Jobs.of({ run: () => Effect.void }))`,
    `${effect}export const synced = Layer.sync(Jobs, () => Jobs.of({ run }))`,
    `${effect}export const built = Layer.effect(Jobs, Effect.gen(function* () { return Jobs.of({ run }) }))`,
    `${effect}export const held = Layer.succeed(Jobs, implementation)`,
    `${effect}export const mapped = Layer.effect(Jobs, Effect.map(load, (run) => ({ run })))`,
    `${effect}export const nested = Layer.sync(Jobs, () => Jobs.of({ run: () => { return { ok: true } } }))`,
    `${effect}export const keyed = Layer.succeed(Context.make(Jobs, impl), { run })`,
    `const Layer = { succeed: (tag: unknown, value: unknown) => [tag, value] }
     export const shadowed = Layer.succeed(Jobs, { run })`,
  ].map((code) => ({ code, filename })),
  invalid: [
    {
      code: `${effect}export const unchecked = Layer.succeed(Jobs, { run: () => Effect.void })`,
      errors: serviceOf(
        `${effect}export const unchecked = Layer.succeed(Jobs, Jobs.of({ run: () => Effect.void }))`
      ),
    },
    {
      code: `${effect}export const curried = Layer.succeed(Jobs)({ run })`,
      errors: serviceOf(
        `${effect}export const curried = Layer.succeed(Jobs)(Jobs.of({ run }))`
      ),
    },
    {
      code: `${effect}export const member = Layer.succeed(Services.Jobs, { run })`,
      errors: serviceOf(
        `${effect}export const member = Layer.succeed(Services.Jobs, Services.Jobs.of({ run }))`
      ),
    },
    {
      code: `${effect}class Jobs { static readonly layer = Layer.sync(this, () => ({ run })) }`,
      errors: serviceOf(
        `${effect}class Jobs { static readonly layer = Layer.sync(this, () => (this.of({ run }))) }`
      ),
    },
    {
      code: `${effect}export const branched = Layer.sync(Jobs, () => { if (fast) { return { run: fastRun } } return { run } })`,
      errors: [{ messageId: "serviceOf" }, { messageId: "serviceOf" }],
    },
    ...[
      `${effect}export const succeeded = Layer.effect(Jobs, Effect.succeed({ run: Effect.void }))`,
      `${effect}export const synced = Layer.sync(Jobs, () => ({ run }))`,
      `${effect}export const block = Layer.sync(Jobs, () => { return { run } })`,
      `${effect}export const generated = Layer.effect(Jobs, Effect.gen(function* () { return { run } }))`,
      `${effect}export const piped = Layer.effect(Jobs, Effect.gen(function* () { return { run } }).pipe(Effect.withSpan("Jobs")))`,
      `import { Layer as L } from "effect"
       export const aliased = L.succeed(Jobs, { run })`,
      `import * as E from "effect"
       export const barrel = E.Layer.effect(Jobs, E.Effect.gen(function* () { return { run } }))`,
      `import { succeed } from "effect/Layer"
       export const member = succeed(Jobs, { run })`,
    ].map((code) => ({ code, errors: [{ messageId: "serviceOf" }] })),
  ].map((test) => ({ ...test, filename })),
})
