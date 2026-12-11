import { ruleTester } from "../../../../test/rule-tester.ts"
import { noThrowInEffectGenerator } from "./no-throw-in-effect-generator.ts"

const errors = [{ messageId: "throwInGenerator" }]

ruleTester("ts").run("no-throw-in-effect-generator", noThrowInEffectGenerator, {
  valid: [
    `import { Effect } from "effect"
       export const explicitDefect = Effect.gen(function* () {
         return yield* Effect.die(new Error("intentional defect"))
       })`,
    `import { Effect } from "effect"
       export const typed = Effect.gen(function* () {
         return yield* new InvalidInputError({ field: "email" })
       })`,
    `import { Effect } from "effect"
       export const locallyCaught = Effect.gen(function* () {
         try {
           throw new Error("locally recovered")
         } catch {
           return "recovered"
         }
       })`,
    `import { Effect } from "effect"
       export const nestedThunk = Effect.gen(function* () {
         return yield* Effect.sync(() => {
           throw new Error("intentional synchronous defect")
         })
       })`,
    `let reassignable = function* () {
         throw new Error("not a const")
       }
       import { Effect } from "effect"
       export const indirect = Effect.gen(reassignable)`,
    `const fakeEffect = { gen: <A>(body: () => Generator<never, A, never>): A => body().next().value }
       export const lookalike = fakeEffect.gen(function* () {
         throw new Error("ordinary generator")
       })`,
    `import * as EffectModule from "effect/Effect"
       const fakeEffect = { gen: (body: () => Generator) => body }
       export const shadowedImport = () => {
         const EffectModule = fakeEffect
         return EffectModule.gen(function* () {
           throw new Error("shadowed Effect module")
         })
       }`,
    `const Effect = { gen: (body: () => Generator) => body }
       export const shadowed = Effect.gen(function* () {
         throw new Error("local Effect")
       })`,
    `export function* plain() {
         throw new Error("not an Effect generator")
       }`,
  ].map((code) => ({ code })),
  invalid: [
    ...[
      `import { Effect } from "effect"
       export const throwsInGen = Effect.gen(function* () {
         yield* Effect.void
         throw new Error("invalid user input")
       })`,
      `import { Effect as Fx } from "effect"
       export const aliased = Fx.gen(function* () {
         throw new Error("invalid aliased input")
       })`,
      `import { gen as generate } from "effect/Effect"
       export const throwsInAliasedGen = generate(function* () {
         throw new Error("invalid order input")
       })`,
      `import * as EffectPackage from "effect"
       export const throwsInPackageGen = EffectPackage.Effect.gen(function* () {
         throw new Error("invalid package input")
       })`,
      `import { fn as traced } from "effect/Effect"
       export const throwsInNamedFn = traced("throwsInNamedFn")(function* () {
         throw new Error("invalid named operation input")
       })`,
      `import { Effect } from "effect"
       export const throwsInDirectFn = Effect.fn(function* () {
         throw new Error("invalid direct operation input")
       })`,
      `import { Effect } from "effect"
       export const throwsInWrappedGen = Effect.gen(
         (function* () {
           throw new Error("invalid wrapped generator input")
         }) satisfies () => Generator<never, never, never>
       )`,
      `import { fnUntraced as untraced } from "effect/Effect"
       export const throwsInUntracedFn = untraced(function* () {
         throw new Error("invalid untraced operation input")
       })`,
      `import * as EffectModule from "effect/Effect"
       export const throwsInEagerFn = EffectModule.fnUntracedEager(function* () {
         throw new Error("invalid eager operation input")
       })`,
      `import { Effect } from "effect"
       export const rethrowsFromCatch = Effect.gen(function* () {
         try {
           yield* Effect.void
         } catch (cause) {
           throw cause
         }
       })`,
      `import { Effect } from "effect"
       export const finallyOnly = Effect.gen(function* () {
         try {
           throw new Error("finally does not catch")
         } finally {
           yield* Effect.log("done")
         }
       })`,
      `import { Effect } from "effect"
       const body = function* () {
         throw new Error("bound to a const")
       }
       export const indirect = Effect.gen(body)`,
      `import { Effect } from "effect"
       export class Service {
         run = Effect.gen(this, function* () {
           throw new Error("with self")
         })
       }`,
    ].map((code) => ({ code, errors })),
    {
      code: `import { Effect } from "effect"
         export const inTest = Effect.gen(function* () {
           throw new Error("invalid fixture")
         })`,
      errors,
      filename: "packages/core/src/x.test.ts",
    },
  ],
})
