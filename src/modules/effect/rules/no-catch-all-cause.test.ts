import { ruleTester } from "../../../../test/rule-tester.ts"
import { noCatchAllCause } from "./no-catch-all-cause.ts"

const imports = `import { Cause, Effect, Layer, Stream } from "effect"\n`

ruleTester("ts").run("no-catch-all-cause", noCatchAllCause, {
  valid: [
    ...[
      'const a = effect.pipe(Effect.catchTag("DomainError", handle))',
      "const b = effect.pipe(Effect.catchTags({ DomainError: handle }))",
      "const c = custom.catchCause((cause) => handle(cause))",
      "const d = program.pipe(Effect.catch(() => fallback), Effect.matchCause({ onFailure: render, onSuccess: render }))",
      "const e = program.pipe(Effect.tapCause((cause) => Effect.logError(cause)))",
      "const f = warmCache.pipe(Effect.ignoreCause({ log: true }))",
      "const g = queue.ignoreCause(job)\nconst h = custom.catchDefect(() => fallback)",
      "const handlers = { catchCause: 1 }\nexport const i = handlers.catchCause",
    ].map((code) => `${imports}${code}`),
    "const Effect = { catchCause: (value: unknown) => value }\nconst safe = Effect.catchCause(program)",
    `import { catchCause } from "effect/Effect"
export class C { catchCause() {} }
export class D { catchCause = 1 }
export interface X { catchCause: boolean }
export interface Y { catchCause(): void }
export type Z = Ns.catchCause
`,
  ].map((code) => ({ code })),
  invalid: [
    ...[
      'import { Effect as E } from "effect"\nconst a = program.pipe(E.catchCause(() => E.void))',
      `${imports}const b = program.pipe(Effect.catchCauseIf(Cause.hasDies, () => Effect.void))`,
      `${imports}const c = program.pipe(Effect.catchCauseFilter(filter, () => Effect.void))`,
      `${imports}const d = AppLive.pipe(Layer.catchCause(() => FallbackLive))`,
      `${imports}const e = events.pipe(Stream.catchCause(() => Stream.empty))`,
      'import { catchCause } from "effect/Effect"\nexport const f = program.pipe(catchCause(() => fallback))',
      'import * as E from "effect"\nexport const g = program.pipe(E.Effect.catchCause(() => fallback))',
      'import { catchCause } from "effect/Effect"\nexport const handlers = { catchCause }',
    ].map((code) => ({ code, errors: [{ messageId: "catchCause" }] })),
    {
      code: `${imports}const safe = program.pipe(Effect.sandbox, Effect.catch(() => Effect.void))`,
      errors: [{ messageId: "sandbox" }],
    },
    {
      code: `${imports}const safe = program.pipe(Effect.catchDefect(() => Effect.succeed(fallback)))`,
      errors: [{ messageId: "catchDefect" }],
    },
  ],
})
