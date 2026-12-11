import { ruleTester } from "../../../../test/rule-tester.ts"
import { noUnredactedValueInDiagnostic } from "./no-unredacted-value-in-diagnostic.ts"

const filename = "packages/core/src/x.ts"

const secret = `import { Console, Data, Effect, Layer, Redacted, Schema } from "effect"
declare const send: (token: string) => Effect.Effect<void>
const secret = Redacted.make("api-token")`

ruleTester("ts").run(
  "no-unredacted-value-in-diagnostic",
  noUnredactedValueInDiagnostic,
  {
    valid: [
      `${secret}
       export const wrappedLog = Effect.logInfo("api token").pipe(Effect.annotateLogs({ token: secret }))`,
      `${secret}
       export const bareReveal = Redacted.value(secret)`,
      `${secret}
       export const trustedBoundary = { Authorization: \`Bearer \${Redacted.value(secret)}\` }`,
      `${secret}
       export const deferred = console.debug(() => Redacted.value(secret))`,
      {
        name: "the Effect a data-first span or annotation wraps is not diagnostic data",
        code: `${secret}
               export const spanned = Effect.withSpan(send(Redacted.value(secret)), "send")
               export const annotated = Effect.annotateLogs(send(Redacted.value(secret)), { requestId: "r" })`,
      },
      {
        name: "a class that is not an Error",
        code: `${secret}
               class Request { constructor(readonly token: string) {} }
               export const request = new Request(Redacted.value(secret))`,
      },
      `export const shadowedRedacted = () => {
         const Redacted = { value: (value: string) => value }
         return console.error(Redacted.value("public"))
       }`,
      `${secret}
       export const shadowedConsole = (console: { readonly error: (value: unknown) => void }) =>
         console.error(Redacted.value(secret))`,
      `${secret}
       export const shadowedError = (Error: new (message?: string) => { readonly message: string }) =>
         new Error(Redacted.value(secret))`,
      `import { value as unwrapNewtype } from "effect/Newtype"
       declare const unrelated: never
       export const unrelatedValueImport = console.info(unwrapNewtype(unrelated))`,
      `import { Redacted } from "effect"
       const secret = Redacted.make("api-token")
       const Effect = { logInfo: (...values: ReadonlyArray<unknown>) => values }
       export const shadowedEffect = Effect.logInfo(Redacted.value(secret))`,
    ].map((test) =>
      typeof test === "string"
        ? { code: test, filename }
        : { ...test, filename }
    ),
    invalid: [
      `${secret}
       const storedReveal = Redacted.value(secret)
       export const storedThenLogged = Effect.logWarning("api token", storedReveal)`,
      `${secret}
       export const effectLogLeak = Effect.logInfo("api token", Redacted.value(secret))`,
      `${secret}
       import { logError as reportEffectError } from "effect/Effect"
       import * as RedactedModule from "effect/Redacted"
       export const namedEffectLogLeak = reportEffectError(\`request failed with \${RedactedModule.value(secret)}\`)`,
      `${secret}
       import { value as revealSecret } from "effect/Redacted"
       export const consoleLeak = console.warn("api token=" + revealSecret(secret))`,
      `${secret}
       export const errorLeak = new Error(["request failed", Redacted.value(secret)].join(": "))`,
      `${secret}
       export const errorCallLeak = Error(Redacted.value(secret))`,
      `${secret}
       class AuthError extends Data.TaggedError("AuthError")<{ readonly token: string }> {}
       export const taggedErrorLeak = new AuthError({ token: Redacted.value(secret) })`,
      `${secret}
       class AuthError extends Schema.TaggedError<AuthError>()("AuthError", { token: Schema.String }) {}
       export const schemaErrorLeak = new AuthError({ token: Redacted.value(secret) })`,
      `${secret}
       class BaseError extends Error {}
       class AuthError extends BaseError {}
       export const subclassLeak = new AuthError(Redacted.value(secret))`,
      `${secret}
       export const failureLeak = Effect.fail(Redacted.value(secret))`,
      `${secret}
       export const effectConsoleLeak = Console.log("token", Redacted.value(secret))`,
      `${secret}
       export const spanNameLeak = Effect.withSpan(send("x"), \`send \${Redacted.value(secret)}\`)`,
      `${secret}
       export const spanAttributeLeak = send("x").pipe(Effect.withSpan("send", { attributes: { token: Redacted.value(secret) } }))`,
      `${secret}
       export const layerSpanLeak = Layer.span("boot", { attributes: { token: Redacted.value(secret) } })`,
      `${secret}
       export const fnSpanLeak = Effect.fn("send", { attributes: { token: Redacted.value(secret) } })(function* () {})`,
      `${secret}
       export const leveledLeak = Effect.logWithLevel("Info")("token", Redacted.value(secret))`,
      `${secret}
       export const logAnnotationLeak = Effect.annotateLogs(Effect.void, { token: Redacted.value(secret) })`,
      `${secret}
       export const keyValueAnnotationLeak = send("x").pipe(Effect.annotateLogs("token", Redacted.value(secret)))`,
      `${secret}
       export const scopedLogAnnotationLeak = Effect.annotateLogsScoped({ token: Redacted.value(secret) })`,
      `${secret}
       export const spanAnnotationLeak = Effect.annotateSpans(Effect.void, "token", Redacted.value(secret))`,
      `${secret}
       import { annotateCurrentSpan as annotateSpan } from "effect/Effect"
       export const currentSpanAnnotationLeak = annotateSpan({ token: Redacted.value(secret) })`,
      `import * as EffectPackage from "effect"
       const secret = EffectPackage.Redacted.make("api-token")
       export const packageLogLeak = EffectPackage.Effect.logInfo("api token", EffectPackage.Redacted.value(secret))`,
      `import { Effect as Fx, Redacted as R } from "effect"
       const secret = R.make("api-token")
       export const aliased = Fx.logDebug("token", R.value(secret))`,
    ].map((code) => ({
      code,
      filename,
      errors: [{ messageId: "unredactedValue" }],
    })),
  }
)
