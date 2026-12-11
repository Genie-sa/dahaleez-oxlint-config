import { ruleTester } from "../../../../test/rule-tester.ts"
import { noUntypedTryPromiseCatch } from "./no-untyped-try-promise-catch.ts"

const imports = `import { Effect } from "effect"\n`
const errors = [{ messageId: "noUntypedTryPromiseCatch" }]

ruleTester("ts").run("no-untyped-try-promise-catch", noUntypedTryPromiseCatch, {
  valid: [
    `${imports}Effect.tryPromise({ try: () => fetch(url), catch: (cause) => new FetchError({ cause }) })`,
    `${imports}Effect.tryPromise({ try: () => fetch(url), "catch": (cause) => new FetchError({ cause }) })`,
    `${imports}const parsed = Effect.try({ try: () => JSON.parse(input), catch: (cause) => new ParseError({ cause }) })`,
    `${imports}Task.tryPromise(() => fetch(url))`,
    `${imports}const parsed = Result.try(() => JSON.parse(input))`,
    `${imports}const base = { catch: (cause: unknown) => new FetchError({ cause }) }
       Effect.tryPromise({ ...base, try: () => fetch(url) })`,
    `${imports}Effect.tryPromise(requestOptions(url))`,
    `${imports}const options = { try: () => fetch(url), catch: (cause: unknown) => new FetchError({ cause }) }
       Effect.tryPromise(options)`,
    "const Effect = { tryPromise: (run: () => unknown) => run() }\nEffect.tryPromise(() => fetch(url))",
  ].map((code) => ({ code })),
  invalid: [
    `${imports}Effect.tryPromise(() => fetch(url))`,
    `${imports}Effect.tryPromise({ try: () => fetch(url) })`,
    `${imports}const parsed = Effect.try(() => JSON.parse(input))`,
    `${imports}const parsed = Effect.try({ try: () => JSON.parse(input) })`,
    `${imports}const options = { try: () => fetch(url) }\nEffect.tryPromise(options)`,
    'import * as T from "effect/Effect"\nconst response = T.tryPromise(() => fetch(url))',
    'import { Effect as Fx } from "effect"\nconst response = Fx.tryPromise(() => fetch(url))',
    'import { tryPromise } from "effect/Effect"\nconst response = tryPromise(() => fetch(url))',
  ].map((code) => ({ code, errors })),
})
