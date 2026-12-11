import { ruleTester } from "../../../../test/rule-tester.ts"
import { noFloatingEffect } from "./no-floating-effect.ts"

const filename = "src/program.ts"
const imports = 'import { Effect } from "effect"\n'
const errors = [{ messageId: "noFloatingEffect" }]
const untyped = { dahaleez: { typeAware: false } }

ruleTester().run("no-floating-effect", noFloatingEffect, {
  valid: [
    {
      code: `${imports}export const program = Effect.gen(function* () { yield* Effect.log("start"); return 1 })\n`,
    },
    {
      code: `${imports}export const program = () => { return Effect.log("start") }\n`,
    },
    {
      code: `${imports}Effect.runFork(Effect.log("start"))\n`,
    },
    {
      code: `${imports}void Effect.runPromise(Effect.log("start"))\n`,
    },
    {
      code: `${imports}const log = (message: string): void => { console.log(message) }\nlog("start")\n`,
    },
    {
      code: `${imports}const Effect2 = { log: (message: string) => message }\nEffect2.log("start")\n`,
    },
    {
      code: 'const Effect = { log: (message: string) => message }\nEffect.log("start")\n',
      settings: untyped,
    },
    {
      code: `${imports}let count = 0\ncount += 1\n`,
    },
    {
      code: `${imports}const helper = (value: number) => value\nhelper(1)\n`,
      settings: untyped,
    },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    {
      code: `${imports}export const program = Effect.gen(function* () { Effect.log("start"); return 1 })\n`,
      errors,
    },
    {
      code: `${imports}const save = (id: string) => Effect.succeed(id)\nexport const program = Effect.gen(function* () { save("a"); return 1 })\n`,
      errors,
    },
    {
      code: `${imports}export const program = (ready: boolean) => Effect.gen(function* () { ready && Effect.log("ready") })\n`,
      errors,
    },
    {
      code: `${imports}export const program = Effect.sync(() => { Effect.fail("boom").pipe(Effect.asVoid) })\n`,
      errors,
    },
    {
      code: 'import { Effect as Fx } from "effect"\nexport const program = Fx.gen(function* () { Fx.logInfo("start") })\n',
      errors,
    },
    {
      code: `${imports}export const program = Effect.gen(function* () { Effect.log("start"); return 1 })\n`,
      settings: untyped,
      errors,
    },
    {
      code: 'import * as E from "effect"\nexport const program = E.Effect.gen(function* () { E.Effect.fail("boom") })\n',
      settings: untyped,
      errors,
    },
    {
      code: 'import { log } from "effect/Effect"\nlog("start")\n',
      settings: untyped,
      errors,
    },
    {
      code: `${imports}Effect.void\n`,
      settings: untyped,
      errors,
    },
  ].map((test) => ({ ...test, filename })),
})
