import { ruleTester } from "../../../../test/rule-tester.ts"
import { noEffectFnPipe } from "./no-effect-fn-pipe.ts"

const filename = "packages/core/src/x.ts"

ruleTester("ts").run("no-effect-fn-pipe", noEffectFnPipe, {
  valid: [
    `import { Effect } from "effect"
     export const f = Effect.fn("f")(function* () { return 1 }, Effect.annotateLogs({ method: "f" }))`,
    `import { Effect } from "effect"
     export const g = Effect.gen(function* () { return 1 }).pipe(Effect.withSpan("g"))`,
    `import { Effect } from "effect"
     export const h = (n: number) => Effect.succeed(n).pipe(Effect.delay("1 second"))`,
    `import { Effect } from "effect"
     export const once = Effect.fn(function* () { return 1 })().pipe(Effect.orDie)`,
    `import { Effect } from "effect"
     export const run = Effect.fnUntraced(function* (n: number) { return n })(1).pipe(Effect.orDie)`,
    `import { Effect } from "effect"
     let base = Effect.fn("base")(function* () { return 1 })
     export const wrapped = base.pipe(Effect.orDie)`,
    `const Effect = { fn: (name: string) => (body: unknown) => ({ pipe: (f: unknown) => [name, body, f] }) }
     export const shadowed = Effect.fn("f")(function* () { return 1 }).pipe(Effect.fn)`,
  ].map((code) => ({ code, filename })),
  invalid: [
    {
      code: `import { Effect } from "effect"
             export const f = Effect.fn("f")(function* () { return 1 }).pipe(Effect.retry({ times: 2 }))`,
      errors: [
        {
          messageId: "fnPipe",
          suggestions: [
            {
              messageId: "moveIntoFn",
              output: `import { Effect } from "effect"
             export const f = Effect.fn("f")(function* () { return 1 }, Effect.retry({ times: 2 }))`,
            },
          ],
        },
      ],
    },
    {
      code: `import { Effect as Fx } from "effect"
             export const f = Fx.fnUntraced(function* () { return 1 }).pipe(Fx.orDie)`,
      errors: [
        {
          messageId: "fnPipe",
          suggestions: [
            {
              messageId: "moveIntoFn",
              output: `import { Effect as Fx } from "effect"
             export const f = Fx.fnUntraced(function* () { return 1 }, Fx.orDie)`,
            },
          ],
        },
      ],
    },
    {
      code: `import { Effect } from "effect"
             const base = Effect.fn("base")(function* () { return 1 })
             export const wrapped = base.pipe(Effect.retry({ times: 1 }))`,
      errors: [{ messageId: "fnPipe", suggestions: [] }],
    },
    {
      code: `import { Effect } from "effect"
             const base = Effect.fn("base")(function* () { return 1 })
             const alias = base
             export const wrapped = alias.pipe(Effect.retry({ times: 1 }))`,
      errors: [{ messageId: "fnPipe", suggestions: [] }],
    },
    {
      code: `import * as E from "effect"
             export const f = E.Effect.fn(function* () { return 1 }, E.Effect.orDie).pipe(E.Effect.withSpan("f"))`,
      errors: [
        {
          messageId: "fnPipe",
          suggestions: [
            {
              messageId: "moveIntoFn",
              output: `import * as E from "effect"
             export const f = E.Effect.fn(function* () { return 1 }, E.Effect.orDie, E.Effect.withSpan("f"))`,
            },
          ],
        },
      ],
    },
    {
      code: `import { fnUntracedEager } from "effect/Effect"
             import { Effect } from "effect"
             const steps = [Effect.orDie] as const
             export const f = fnUntracedEager(function* () { return 1 }).pipe(...steps)`,
      errors: [{ messageId: "fnPipe", suggestions: [] }],
    },
  ].map((test) => ({ ...test, filename })),
})
