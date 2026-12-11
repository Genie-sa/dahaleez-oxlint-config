import { ruleTester } from "../../../../test/rule-tester.ts"
import { noSwallowedFailure } from "./no-swallowed-failure.ts"

const imports = `import { Effect, Scope, Stream } from "effect"\n`

ruleTester("ts").run("no-swallowed-failure", noSwallowedFailure, {
  valid: [
    ...[
      'export const a = work.pipe(Effect.ignore({ log: "Warn", message: "cache warmup is best effort" }))',
      "export const b = Effect.ignore(warmCache, { log: true })",
      'export const c = work.pipe(Effect.ignoreCause({ log: "Error" }))',
      'export const e = work.pipe(Effect.catchTag("NotFoundError", () => Effect.succeed(undefined)))',
      "export const f = load.pipe(Effect.catchTags({ NotFound: () => Effect.succeed(null) }))",
      "export const g = load.pipe(Effect.orElseSucceed(() => cachedUser))",
      "export const h = Effect.orElseSucceed(load, () => defaultSettings(tenant))",
      "export const i = load.pipe(Effect.orElseSucceed(() => { audit(); return null }))",
      "export const j = Other.orElseSucceed(() => null)",
      "export const k = load.pipe(Effect.catch(() => loadFromReplica))",
      "export const l = load.pipe(Effect.catch(() => Effect.succeed(cachedUser)))",
      'export const m = load.pipe(Effect.catch((error) => Effect.logError("load failed", error)))',
      "export const n = Other.catch(() => Effect.void)",
      "const resource = Effect.acquireRelease(open, (handle) => handle.close.pipe(Effect.ignore))",
      "const fin = Effect.addFinalizer(() => flush.pipe(Effect.ignore))",
      "const o = work.pipe(Effect.ensuring(flush.pipe(Effect.ignore)))",
      "const p = Effect.onExit(work, () => flush.pipe(Effect.ignore))",
      "const q = Scope.addFinalizer(scope, flush.pipe(Effect.ignore))",
    ].map((code) => `${imports}${code}`),
    `const Effect = { ignore: <A>(self: A) => self }
     export const shadowed = work.pipe(Effect.ignore)`,
    `import { ignore } from "effect/Effect"
export class C { ignore() {} }
export class D { ignore = 1 }
export interface X { ignore: boolean }
export interface Y { ignore(): void }
export type Z = Ns.ignore
`,
  ].map((code) => ({ code })),
  invalid: [
    ...[
      "export const a = work.pipe(Effect.ignore)",
      "export const b = Effect.ignoreCause(work)",
      "export const c = Effect.ignore(warmCache)",
      "export const d = work.pipe(Effect.ignore({ log: false }))",
      "export const e = Effect.ignoreCause(work, { log: undefined })",
      'export const f = work.pipe(Effect.tapError((e) => Effect.logWarning("sync failed", e)), Effect.ignore)',
      "const g = Effect.acquireRelease(open.pipe(Effect.ignore), () => Effect.void)",
      "const h = Effect.ensuring(work.pipe(Effect.ignore), flush)",
      'import { Effect as Fx } from "effect"\nexport const i = work.pipe(Fx.ignore)',
      'import { ignore } from "effect/Effect"\nexport const options = { ignore }',
      'import * as E from "effect"\nexport const j = work.pipe(E.Effect.ignoreCause)',
    ].map((code) => ({
      code: code.startsWith("import") ? code : `${imports}${code}`,
      errors: [{ messageId: "silentIgnore" }],
    })),
    ...[
      "export const a = work.pipe(Effect.catch(() => Effect.void))",
      "export const b = work.pipe(Effect.catchCause((_cause) => Effect.succeed([])))",
      "export const c = load.pipe(Effect.catch((_error) => Effect.succeed(null)))",
      "export const d = Effect.catch(load, () => { return Effect.succeed([]) })",
      "export const e = events.pipe(Stream.catch(() => Stream.empty))",
      "export const f = events.pipe(Stream.catchCause(() => Stream.empty))",
      "export const g = load.pipe(Effect.catch(() => Effect.succeedNone))",
    ].map((code) => ({
      code: `${imports}${code}`,
      errors: [{ messageId: "silentCatch" }],
    })),
    ...[
      "export const a = load.pipe(Effect.orElseSucceed(() => null))",
      "export const b = Effect.orElseSucceed(load, () => [])",
      "export const c = load.pipe(Effect.orElseSucceed(() => {}))",
      "export const d = load.pipe(Effect.orElseSucceed(() => { return undefined }))",
    ].map((code) => ({
      code: `${imports}${code}`,
      errors: [{ messageId: "orElseSucceed" }],
    })),
  ],
})
