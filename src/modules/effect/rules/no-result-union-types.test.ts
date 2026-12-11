import { ruleTester } from "../../../../test/rule-tester.ts"
import { noResultUnionTypes } from "./no-result-union-types.ts"

const imports = `import { Effect } from "effect"\n`
const errors = [{ messageId: "resultUnion" }]

ruleTester("ts").run("no-result-union-types", noResultUnionTypes, {
  valid: [
    `import { Result } from "effect"
     export type Claim = Result.Result<string, Error>`,
    `${imports}export type RunState = { readonly status: "queued" } | { readonly status: "running"; readonly startedAt: number }`,
    `import { Schema } from "effect"
     export const SubmitResult = Schema.Union([Schema.Struct({ ok: Schema.Literal(true) }), Schema.Struct({ ok: Schema.Literal(false) })])`,
    `${imports}export type Flags = { readonly ok: boolean }`,
    `${imports}export type ReceiptReadResult = { readonly kind: "absent" } | VerifiedReceipt`,
    `${imports}export type PublicationResult = "published" | "not-claimed"`,
    `${imports}export type AuthResult<T> = { data: T; error: null } | { data: null; error: { message: string } }`,
    `${imports}export type Either = { readonly ok: true } | { readonly ok: true; readonly cached: true }`,
    `${imports}export type Probe = { readonly kind: "ok" } | { readonly kind: "ok"; readonly retried: true }`,
    "export type ClaimResult = { ok: true } | { ok: false }",
    {
      code: `${imports}export type ClaimResult = { ok: true } | { ok: false }`,
      options: [{ allow: ["ClaimResult"] }],
    },
    {
      code: `${imports}export type Parsed = { success: true } | { success: false }`,
      options: [{ discriminants: ["ok"] }],
    },
  ],
  invalid: [
    ...[
      `${imports}export type ClaimResult = { readonly ok: true; readonly runId: string } | { readonly ok: false; readonly reason: string }`,
      `${imports}type Outcome<A> = { _tag: "Success"; value: A } | { _tag: "Failure"; error: unknown }`,
      `${imports}export type Parsed = { success: true; data: string } | { success: false; issues: Array<string> }`,
      `${imports}export type LoadFactsResult = { readonly kind: "loaded"; readonly facts: Facts } | { readonly kind: "lost" } | { readonly kind: "deadline-exceeded" }`,
      `${imports}type MountOutcome = { readonly mounted: true } | { readonly kind: "dom-failure" | "transport-failure"; readonly mounted: false }`,
      `${imports}export type StartFailure = Started | { readonly code: 409 } | { readonly code: 410; readonly retryAt: number }`,
      `${imports}export type Check = { readonly status: "ok" } | { readonly status: "error"; readonly detail: string } | null`,
      `import * as E from "effect"\nexport type Saved = { readonly "ok": true } | { readonly "ok": false }`,
    ].map((code) => ({ code, errors })),
    {
      code: `${imports}export type Sent = { delivered: true } | { delivered: false }`,
      options: [{ discriminants: ["delivered"] }],
      errors,
    },
  ],
})
