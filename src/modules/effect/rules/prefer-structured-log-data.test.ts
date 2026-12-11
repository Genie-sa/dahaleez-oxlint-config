import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferStructuredLogData } from "./prefer-structured-log-data.ts"

const filename = "packages/core/src/x.ts"

ruleTester("ts").run("prefer-structured-log-data", preferStructuredLogData, {
  valid: [
    `import { Effect } from "effect"
     declare const runId: string
     export const annotated = Effect.logWarning("session video frame dropped").pipe(
       Effect.annotateLogs({ runId })
     )`,
    `import { Effect } from "effect"
     const payload = { jobId: "job-1" }
     export const formatted = Effect.logInfo(JSON.stringify(payload, null, 2))`,
    `import { Effect } from "effect"
     const payload = { jobId: "job-1" }
     export const shadowedJson = () => {
       const JSON = { stringify: (value: unknown) => String(value) }
       return Effect.logInfo(JSON.stringify(payload))
     }`,
    `const Effect = { logInfo: (...values: ReadonlyArray<unknown>) => values }
     export const shadowed = Effect.logInfo("payload", JSON.stringify({ a: 1 }))`,
    `import { Effect } from "effect"
     declare const parts: ReadonlyArray<string>
     export const spread = Effect.log(...parts)`,
    `import { Console } from "effect"
     export const other = Console.log("payload", JSON.stringify({ a: 1 }))`,
    `import { Effect } from "effect"
     export const fixed = Effect.log(\`session \` + "video frame " + \`dropped\`)`,
    {
      name: "a cause handler's parameter is the log's cause",
      code: `import { Effect } from "effect"
             declare const load: Effect.Effect<void, Error>
             export const logged = load.pipe(Effect.catchCause((cause) => Effect.logError("load failed", cause)))`,
    },
    {
      name: "a Cause constructor call is the log's cause",
      code: `import { Cause, Effect } from "effect"
             export const logged = Effect.logError("load failed", Cause.fail("boom"))`,
    },
    {
      name: "a Cause-typed value is the log's cause, through tsrs",
      code: `import { Cause, Effect } from "effect"
             declare const failure: Cause.Cause<string>
             export const logged = Effect.logError("load failed", failure)`,
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    {
      code: `import { Effect } from "effect"
             const payload = { jobId: "job-1", status: "complete" }
             export const stringified = Effect.logInfo(JSON.stringify(payload))`,
      errors: [{ messageId: "stringifiedLogData" }],
    },
    {
      code: `import { logInfo } from "effect/Effect"
             const payload = { jobId: "job-1" }
             export const named = logInfo("payload", JSON.stringify(payload))`,
      errors: [{ messageId: "stringifiedLogData" }],
    },
    {
      code: `import { Effect } from "effect"
             const payload = { jobId: "job-1" }
             export const structured = Effect.logInfo("payload", payload)`,
      errors: [{ messageId: "extraLogArgument" }],
    },
    {
      code: `import { Effect as Fx } from "effect"
             declare const error: Error
             export const aliased = Fx.logError("request failed", error, 2)`,
      errors: [
        { messageId: "extraLogArgument" },
        { messageId: "extraLogArgument" },
      ],
    },
    {
      name: "a handler parameter that is not a Cause stays an extra argument",
      code: `import { Effect } from "effect"
             declare const load: Effect.Effect<void, Error>
             export const logged = load.pipe(Effect.catch((error) => Effect.logError("load failed", error)))`,
      errors: [{ messageId: "extraLogArgument" }],
    },
    {
      code: `import { Effect } from "effect"
             export const leveled = Effect.logWithLevel("Info")("payload", { a: 1 })`,
      errors: [{ messageId: "extraLogArgument" }],
    },
    {
      code: `import * as E from "effect"
             export const barrel = E.Effect.log(JSON.stringify({ a: 1 }) as string)`,
      errors: [{ messageId: "stringifiedLogData" }],
    },
    {
      code: `import { Effect } from "effect"
             export const optional = Effect.log(JSON.stringify?.({ a: 1 }))`,
      errors: [{ messageId: "stringifiedLogData" }],
    },
    {
      name: "a template message with an expression",
      code: `import { Effect } from "effect"
             declare const runId: string
             export const templated = Effect.logWarning(\`run \${runId} failed\`)`,
      errors: [{ messageId: "dynamicMessage" }],
    },
    {
      name: "a concatenated message",
      code: `import { Effect } from "effect"
             declare const runId: string
             export const joined = Effect.log("run " + runId + " failed")`,
      errors: [{ messageId: "dynamicMessage" }],
    },
  ].map((test) => ({ ...test, filename })),
})
