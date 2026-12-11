import { ruleTester } from "../../../../test/rule-tester.ts"
import { noEagerAcquire } from "./no-eager-acquire.ts"

const filename = "packages/core/src/x.ts"
const resources = `import { Effect } from "effect"
declare class Pool { close(): void }
const shared = new Pool()
const release = (pool: Pool) => Effect.sync(() => pool.close())
`
const acquire = (thunk: string): string =>
  `${resources}export const resource = Effect.acquireRelease(Effect.sync(${thunk}), release)`

ruleTester("ts").run("no-eager-acquire", noEagerAcquire, {
  valid: [
    acquire("() => new Pool()"),
    acquire("() => { const pool = new Pool(); return pool }"),
    acquire("() => { if (ready) { return new Pool() } return new Pool() }"),
    acquire("() => { const make = () => shared; return new Pool() }"),
    acquire("function handle() { return handle }"),
    acquire(
      "() => { const first = second; const second = first; return first }"
    ),
    `${resources}export const promised = Effect.acquireRelease(Effect.tryPromise(() => Promise.resolve(new Pool())), release)`,
    `${resources}export const used = Effect.acquireUseRelease(Effect.sync(() => new Pool()), use, release)`,
    `const Effect = { acquireRelease: (a: number, b: number) => a + b, succeed: (a: number) => a }
     export const local = Effect.acquireRelease(Effect.succeed(1), 2)`,
  ].map((code) => ({ code, filename })),
  invalid: [
    `${resources}export const eager = Effect.acquireRelease(Effect.succeed(new Pool()), release)`,
    `${resources}export const used = Effect.acquireUseRelease(Effect.succeed(shared), use, release)`,
    acquire("() => shared"),
    acquire("() => { const handle = shared; return handle }"),
    acquire("() => { return shared; return new Pool() }"),
    acquire("() => { if (ready) { return shared } return new Pool() }"),
    acquire("function () { return shared }"),
    acquire("(handle = shared) => handle"),
    acquire("() => globalThis"),
    acquire("() => Math"),
    acquire("(other = new Pool(), handle = shared) => handle"),
    `import { Effect as E } from "effect"
     declare const shared: { close(): void }
     export const aliased = E.acquireRelease(E.succeed(shared), () => E.void)`,
    `import * as Effect from "effect/Effect"
     declare const shared: { close(): void }
     export const namespaced = Effect.acquireRelease(Effect.sync(() => shared), () => Effect.void)`,
    `import { acquireRelease, succeed, asVoid } from "effect/Effect"
     declare const shared: { close(): void }
     export const members = acquireRelease(succeed(shared), () => asVoid(succeed(1)))`,
  ].map((code) => ({
    code,
    filename,
    errors: [{ messageId: "eagerAcquire" }],
  })),
})
