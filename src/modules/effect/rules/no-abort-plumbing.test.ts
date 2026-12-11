import { ruleTester } from "../../../../test/rule-tester.ts"
import { noAbortPlumbing } from "./no-abort-plumbing.ts"

const filename = "packages/core/src/x.ts"
const imports = 'import { Effect } from "effect"\n'

ruleTester("ts").run("no-abort-plumbing", noAbortPlumbing, {
  valid: [
    ...[
      `export const getJson = (url: string) =>
  Effect.tryPromise({ try: (signal: AbortSignal) => fetch(url, { signal, keepalive: !signal.aborted }), catch: (cause) => cause })`,
      "export const once = Effect.tryPromise((signal: AbortSignal) => sdk.call({ signal }))",
      "export const read = Effect.promise((signal: AbortSignal) => { signal.throwIfAborted(); return load(signal) })",
      'export const wait = Effect.callback<void>((resume, signal: AbortSignal) => { signal.addEventListener("abort", () => resume(Effect.void)) })',
      "class AbortController {}\nexport const local = () => new AbortController()",
      "const AbortSignal = { timeout: (ms: number) => ms }\nexport const t = AbortSignal.timeout(5000)",
      "interface AbortSignal { readonly reason: string }\nexport const poll = (signal: AbortSignal) => signal.reason",
      "export const held: AbortSignal | undefined = undefined",
      "export const pick = (sdk: { AbortController: unknown }) => sdk.AbortController",
      'import { AbortController as Polyfill } from "abort-controller"\nexport class Controller extends Polyfill implements AbortController {}',
      'declare module "sdk" { export interface Options { readonly signal?: AbortSignal } }',
      "export const finished = (run: { aborted: boolean }) => run.aborted",
      'export const onAbort = (video: HTMLVideoElement) => video.addEventListener("abort", retry)',
    ].map((code) => `${imports}${code}`),
    "export const make = () => new AbortController()",
    'import { Effect as Fx } from "effect"\nexport const read = Fx.tryPromise((signal: AbortSignal) => (signal.aborted ? skip() : load(signal)))',
    'import * as E from "effect"\nexport const wait = E.Effect.callback<void>((resume, signal: AbortSignal) => { signal.onabort = () => resume(E.Effect.void) })',
    {
      code: `${imports}export interface Options { readonly signal?: AbortSignal }`,
      filename: "packages/core/src/sdk.d.ts",
    },
  ].map((test) => (typeof test === "string" ? { code: test, filename } : test)),
  invalid: [
    ...[
      "export const make = () => new AbortController()",
      "export const make = () => new globalThis.AbortController()",
      "export const Controller = AbortController",
      "export const t = AbortSignal.timeout(5000)",
      "export const both = AbortSignal.any([])",
      "export const aborted = () => globalThis.AbortSignal.abort()",
    ].map((code) => ({ code, errors: [{ messageId: "abortSource" }] })),
    ...[
      "export interface RunOptions { readonly signal?: AbortSignal }",
      "export class Runner { private readonly signal: AbortSignal | undefined = undefined }",
      "export const poll = (signal: globalThis.AbortSignal) => signal",
      "export const cancel = (controller: AbortController) => controller",
      "export const forward = (): AbortSignal => current",
      "export type Cancel = AbortSignal | undefined",
      "export type Handler = (input: string, signal?: AbortSignal) => void",
    ].map((code) => ({ code, errors: [{ messageId: "signalParam" }] })),
    {
      code: "export function poll(signal: AbortSignal) { if (signal.aborted) return }",
      errors: [{ messageId: "signalParam" }, { messageId: "signalCheck" }],
    },
    {
      code: "export const check = (options: { signal: { aborted: boolean } }) => options.signal.aborted",
      errors: [{ messageId: "signalCheck" }],
    },
    {
      code: "declare const token: AbortSignal\nexport const stop = () => token.throwIfAborted()",
      errors: [{ messageId: "signalCheck" }],
    },
    {
      code: "export const watch = (abortSignal: EventTarget) => abortSignal.addEventListener(`abort`, () => undefined)",
      errors: [{ messageId: "signalCheck" }],
    },
    {
      code: "export const watch = (s: { signal: { onabort: unknown } }) => { s.signal.onabort = () => undefined }",
      errors: [{ messageId: "signalCheck" }],
    },
    {
      code: `export const shadowed = (() => {
  const Effect = { tryPromise: (f: (signal: AbortSignal) => unknown) => f }
  return Effect.tryPromise((signal: AbortSignal) => signal.aborted)
})()`,
      errors: [
        { messageId: "signalParam" },
        { messageId: "signalParam" },
        { messageId: "signalCheck" },
      ],
    },
  ]
    .map((test) => ({ ...test, code: `${imports}${test.code}` }))
    .concat({
      code: 'import { Effect as Fx } from "effect"\nexport const t = () => Fx.succeed(AbortSignal.timeout(10))',
      errors: [{ messageId: "abortSource" }],
    })
    .map((test) => ({ ...test, filename })),
})
