import { ruleTester } from "../../../../test/rule-tester.ts"
import { noManualTaggedConstruction } from "./no-manual-tagged-construction.ts"

const filename = "packages/core/src/x.ts"
const effect = 'import { Data, Match, Schema } from "effect"\n'
const errors = [{ messageId: "manualConstruction" }]

ruleTester("ts").run(
  "no-manual-tagged-construction",
  noManualTaggedConstruction,
  {
    valid: [
      ...[
        "export const ready = Ready.make({ value })",
        "export const missing = new NotFound({ id })",
        "export const dynamic = { _tag: tag, value }",
        'export const kind = { kind: "Ready", value }',
        'export class Ready extends Data.TaggedClass("Ready")<{ readonly value: number }> {}',
        'export class Idle { readonly _tag = "Idle" }',
        'export const onReady = Match.when({ _tag: "Ready" }, handleReady)',
        'export const notPending = Match.not({ "_tag": "Pending" }, handle)',
        'export const nested = Match.when({ payload: { _tag: "Ready" } }, handle)',
        'export const either = Match.whenOr({ _tag: "Ready" }, { _tag: "Done" }, handle)',
        'export const decoded = Schema.decodeUnknownSync(Event)({ _tag: "Created", id: 1 })',
        'export const batch = Schema.decodeUnknownSync(Events)([{ _tag: "Created" }, { _tag: "Deleted" }] as const)',
        'export const guarded = Schema.is(Event)({ _tag: "Created" })',
        'Schema.asserts(Event, { _tag: "Created" })',
        'export type Ready = { readonly _tag: "Ready" }',
      ].map((code) => `${effect}${code}`),
      `import { Match as M } from "effect"
       export const both = M.whenAnd({ _tag: "Ready" }, handle)`,
      `import * as E from "effect"
       export const onReady = E.Match.when({ _tag: "Ready" }, handle)`,
      `import { when } from "effect/Match"
       export const onReady = when({ _tag: "Ready" }, handleReady)`,
      'export const plain = { _tag: "Ready", payload }',
    ].map((code) => ({ code, filename })),
    invalid: [
      ...[
        'export const value = { _tag: "Ready", payload }',
        'export const computed = { ["_tag"]: "Ready" }',
        'export const quoted = { "_tag": `Ready` }',
        'export const widened = { ...base, _tag: "Ready" } as const',
        'export const make = (value: number) => ({ _tag: "Ready", value })',
        'export const matched = Match.value({ _tag: "Ready" })',
        'export const tagged = Match.tag({ _tag: "Ready" }, handle)',
        'export const encoded = Schema.encodeSync(Event)(wrap({ _tag: "Created" }))',
        'export const list = [{ _tag: "A" }, { _tag: "B" }]',
      ].map((code) => `${effect}${code}`),
      `const Match = { when: (pattern: Ready, handler: Handler) => handler }
       import { Effect } from "effect"
       export const onReady = Match.when({ _tag: "Ready" }, handleReady)`,
      `import type { Effect } from "effect"
       export const value: Effect.Effect<Ready> = succeed({ _tag: "Ready" })`,
      `import * as E from "effect/Schema"
       export const value = { _tag: "Ready" }`,
    ].map((code) => ({
      code,
      filename,
      errors: code.includes("list = [") ? [...errors, ...errors] : errors,
    })),
  }
)
