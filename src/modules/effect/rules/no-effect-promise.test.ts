import { ruleTester } from "../../../../test/rule-tester.ts"
import { noEffectPromise } from "./no-effect-promise.ts"

const imports = `import { Effect } from "effect"\n`
const errors = [{ messageId: "noEffectPromise" }]

ruleTester("ts").run("no-effect-promise", noEffectPromise, {
  valid: [
    `${imports}const a = Effect.promise(() => Promise.resolve(1))`,
    `${imports}const b = Effect.promise(() => Promise.resolve(cached))`,
    `${imports}const c = Effect.promise(() => new Promise((resolve) => setTimeout(resolve, 10)))`,
    `${imports}const d = Effect.promise(() => scheduler.yield())`,
    `${imports}const e = Other.promise(() => fetch(url))`,
    `${imports}const f = Effect.tryPromise({ try: () => fetch(url), catch: (cause) => new FetchError({ cause }) })`,
    "const Effect = { promise: (f: () => unknown) => f }\nconst g = Effect.promise(() => fetch(url))",
  ].map((code) => ({ code })),
  invalid: [
    `${imports}const a = Effect.promise(() => fetch(url))`,
    `${imports}const b = Effect.promise(async () => { return db.query(sql) })`,
    'import * as T from "effect/Effect"\nconst c = T.promise(() => db.query(sql))',
    'import { promise } from "effect/Effect"\nconst d = promise(() => db.query(sql))',
    `${imports}const e = Effect.promise(() => new Promise((resolve, reject) => stream.on("error", reject)))`,
    `${imports}const f = Effect.promise(() => compute(input))`,
    `${imports}const g = Effect.promise(() => response.json())`,
    'import { Effect as Fx } from "effect"\nexport const h = Fx.promise(() => import("./plugin"))',
    `${imports}const i = Effect.promise(() => Promise.resolve(fetch(url)))`,
    `${imports}const j = Effect.promise(() => scheduler.postTask(work))`,
    `${imports}const k = Effect.promise(load)`,
  ].map((code) => ({ code, errors })),
})
