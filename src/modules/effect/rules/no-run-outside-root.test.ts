import { ruleTester } from "../../../../test/rule-tester.ts"
import { noRunOutsideRoot } from "./no-run-outside-root.ts"

const imports =
  'import { ConfigProvider, Effect, ManagedRuntime } from "effect"\n'

ruleTester().run("no-run-outside-root", noRunOutsideRoot, {
  valid: [
    `${imports}export const program = Effect.gen(function* () { return yield* loadUser })\n`,
    `${imports}export const provider = ConfigProvider.fromUnknown({ PORT: "3000" })\n`,
    `${imports}export const provider = ConfigProvider.fromEnvRecord({ PORT: "3000" })\n`,
    `${imports}export const program = Effect.map(loadUser, (user) => user.id)\n`,
    "const Effect = { runPromise: (value: unknown) => value }\nEffect.runPromise(program)\n",
    `${imports}const run = (Effect: { runSync: (value: unknown) => unknown }) => Effect.runSync(program)\n`,
    `${imports}export class Runner { runPromise() {} }\n`,
    'import type { Effect } from "effect"\nexport type Run = typeof Effect.runPromise\n',
    'export { runPromise } from "effect/Effect"\n',
    "export const runtime = ManagedRuntime.make(AppLayer)\n",
  ],
  invalid: [
    {
      code: `${imports}await Effect.runPromise(program)\n`,
      errors: [{ messageId: "runEffect", data: { member: "runPromise" } }],
    },
    {
      code: `${imports}export const handler = () => Effect.runFork(program)\n`,
      errors: [{ messageId: "runEffect" }],
    },
    {
      code: `${imports}export const value = program.pipe(Effect.runSync)\n`,
      errors: [{ messageId: "runEffect" }],
    },
    {
      code: `${imports}export const exit = Effect.runPromiseExitWith(services)(program)\n`,
      errors: [{ messageId: "runEffect" }],
    },
    {
      code: 'import { Effect as Fx } from "effect"\nFx.runCallback(program)\n',
      errors: [{ messageId: "runEffect" }],
    },
    {
      code: 'import * as E from "effect"\nE.Effect.runSyncExit(program)\n',
      errors: [{ messageId: "runEffect" }],
    },
    {
      code: 'import { runPromise } from "effect/Effect"\nrunPromise(program)\n',
      errors: [{ messageId: "runEffect" }],
    },
    {
      code: `${imports}export const runtime = ManagedRuntime.make(AppLayer)\n`,
      errors: [{ messageId: "makeRuntime" }],
    },
    {
      code: 'import * as ManagedRuntime from "effect/ManagedRuntime"\nexport const runtime = ManagedRuntime.make(AppLayer)\n',
      errors: [{ messageId: "makeRuntime" }],
    },
    {
      code: `${imports}export const provider = ConfigProvider.fromEnv()\n`,
      errors: [
        {
          messageId: "installConfigProvider",
          data: { member: "fromEnv" },
        },
      ],
    },
    {
      code: `${imports}export const provider = ConfigProvider.fromDotEnv({ path: ".env" })\n`,
      errors: [{ messageId: "installConfigProvider" }],
    },
    {
      code: `${imports}export const provider = ConfigProvider.fromDir({ rootPath: "/run/secrets" })\n`,
      errors: [{ messageId: "installConfigProvider" }],
    },
  ],
})
