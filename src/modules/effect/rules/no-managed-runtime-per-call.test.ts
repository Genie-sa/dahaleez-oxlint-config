import { ruleTester } from "../../../../test/rule-tester.ts"
import { noManagedRuntimePerCall } from "./no-managed-runtime-per-call.ts"

const filename = "packages/core/src/x.ts"
const errors = [{ messageId: "noManagedRuntimePerCall" }]

ruleTester("ts").run("no-managed-runtime-per-call", noManagedRuntimePerCall, {
  valid: [
    'import { ManagedRuntime } from "effect"\nexport const runtime = ManagedRuntime.make(AppLive, { memoMap })\nexport const handler = (request: Request) => runtime.runPromise(handle(request))\n',
    'import { Layer } from "effect"\nexport const build = () => Layer.mergeAll(AppLive)\n',
    'import { ManagedRuntime } from "effect"\nexport function local() { const ManagedRuntime = { make: (layer: unknown) => layer }; return ManagedRuntime.make(AppLive) }\n',
    'import { ManagedRuntime } from "effect"\nexport class Server { static runtime = ManagedRuntime.make(AppLive) }\n',
    'import { ManagedRuntime } from "effect"\nexport class Server { static { register(ManagedRuntime.make(AppLive)) } }\n',
    "export const makeRuntime = () => Other.make(AppLive)\n",
  ].map((code) => ({ code, filename })),
  invalid: [
    'import { ManagedRuntime } from "effect"\nexport async function handler(request: Request) { const runtime = ManagedRuntime.make(AppLive); return runtime.runPromise(handle(request)) }\n',
    'import * as ManagedRuntime from "effect/ManagedRuntime"\nexport const makeRuntime = () => ManagedRuntime.make(AppLive)\n',
    'import * as E from "effect"\nexport const makeRuntime = () => E.ManagedRuntime.make(AppLive)\n',
    'import { ManagedRuntime } from "effect"\nbeforeAll(() => { runtime = ManagedRuntime.make(TestLive) })\n',
    'import { ManagedRuntime as Runtime } from "effect"\nexport const makeRuntime = () => Runtime.make(AppLive)\n',
    'import { ManagedRuntime } from "effect"\nexport class Handler { runtime = ManagedRuntime.make(AppLive) }\n',
  ].map((code) => ({ code, filename, errors })),
})
