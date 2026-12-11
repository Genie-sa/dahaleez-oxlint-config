import { ruleTester } from "../../../../test/rule-tester.ts"
import { noDynamicSpanName } from "./no-dynamic-span-name.ts"

const filename = "packages/core/src/x.ts"
const imports = `import { Effect, Layer, Stream } from "effect"\n`
const errors = [{ messageId: "dynamicSpanName" }]

ruleTester("ts").run("no-dynamic-span-name", noDynamicSpanName, {
  valid: [
    `${imports}const load = Effect.fn("users.load")(function* (id: string) { return yield* find(id) })
const traced = load.pipe(Effect.withSpan("GET /users/:id", { attributes: { userId } }))
const plain = Effect.withSpan(load, \`users.list\`)
`,
    `${imports}const prefix = "UserRepo"
const findById = Effect.fn(\`\${prefix}.findById\`)(function* () { return yield* find() })
const traced = load.pipe(Effect.withSpan(prefix + ".list"))
`,
    {
      name: "an imported module constant is fixed",
      code: `${imports}import { SERVICE } from "./names.ts"
export const traced = load.pipe(Effect.withSpan(\`\${SERVICE}.load\`))`,
    },
    {
      name: "a number or boolean literal adds no cardinality",
      code: `${imports}export const traced = load.pipe(Effect.withSpan("v" + 2), Effect.withLogSpan(\`attempt.\${1}\`))`,
    },
    `${imports}const traced = tracer.withSpan(\`job.\${id}\`, run)\n`,
    `const Effect = { withSpan: (name: string) => name }
     export const traced = Effect.withSpan(\`job.\${id}\`)`,
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    `${imports}const load = (id: string) => Effect.fn(\`users.load.\${id}\`)(function* () { return yield* find(id) })\n`,
    `${imports}const traced = load.pipe(Effect.withSpan(\`GET /users/\${userId}\`))\n`,
    `${imports}const traced = Effect.withSpan(load, "users." + userId)\n`,
    `${imports}const a = Effect.useSpan(\`job.\${job.id}\`, (span) => run(span))\n`,
    `${imports}const b = DbLive.pipe(Layer.withSpan(\`db.\${tenant}\`))\n`,
    `${imports}const b = Layer.span(\`tenant.\${tenant}\`)\n`,
    `${imports}const c = events.pipe(Stream.withSpan("events." + topic))\n`,
    `${imports}const d = load.pipe(Effect.withLogSpan(\`job.\${id}\`))\n`,
    `import { Effect as Fx } from "effect"
     export const traced = load.pipe(Fx.withSpanScoped(\`job.\${id}\`))`,
    `import * as E from "effect"
     export const traced = E.Effect.makeSpan(\`job.\${id}\`)`,
    `import { withSpan } from "effect/Effect"
     export const traced = load.pipe(withSpan(\`job.\${id}\`))`,
  ].map((code) => ({ code, filename, errors })),
})
