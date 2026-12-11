import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferRunMain } from "./prefer-run-main.ts"

const filename = "src/worker.ts"
const imports = `import { Effect, ManagedRuntime } from "effect"\nimport { NodeRuntime } from "@effect/platform-node"\n`
const errors = [{ messageId: "preferRunMain" }]

ruleTester("ts").run("prefer-run-main", preferRunMain, {
  valid: [
    `${imports}NodeRuntime.runMain(main)
main.pipe(Effect.provide(Live), NodeRuntime.runMain)
export const handler = async () => { await Effect.runPromise(main) }
export function start() { Effect.runFork(main) }
export class Job { static { Effect.runFork(main) } }
export const result = Effect.runPromise(main)
Other.runPromise(main)
Effect.provide(main, Live)
`,
    `const Effect = { runPromise: (main: unknown) => main }
Effect.runPromise(main)
`,
    `${imports}const runtime = makeRuntime()
runtime.runPromise(main)
`,
  ].map((code) => ({ code, filename })),
  invalid: [
    {
      code: `${imports}Effect.runPromise(main)\n`,
      errors: [
        { messageId: "preferRunMain", data: { runner: "Effect.runPromise" } },
      ],
    },
    ...[
      `${imports}Effect.runPromise(main).then(() => done()).catch(console.error)\n`,
      `${imports}void Effect.runFork(main)\n`,
      `${imports}await Effect.runPromise(main)\n`,
      `${imports}Effect.runSync(main)\n`,
      `${imports}Effect.runCallback(main)\n`,
      `${imports}main.pipe(Effect.provide(Live), Effect.runPromise)\n`,
      `${imports}Effect.runPromiseWith(services)(main)\n`,
      `${imports}if (import.meta.main) { Effect.runPromise(main) }\n`,
      `${imports}const runtime = ManagedRuntime.make(Live)\nruntime.runPromise(main)\n`,
      'import { Effect as Fx } from "effect"\nFx.runPromiseExit(main)\n',
      'import * as E from "effect"\nE.Effect.runFork(main)\n',
      'import { runPromise } from "effect/Effect"\nrunPromise(main)\n',
    ].map((code) => ({ code, errors })),
  ].map((test) => ({ ...test, filename })),
})
