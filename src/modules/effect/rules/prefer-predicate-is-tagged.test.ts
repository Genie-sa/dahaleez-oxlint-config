import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferPredicateIsTagged } from "./prefer-predicate-is-tagged.ts"

const filename = "packages/core/src/x.ts"
const inEffectFile = (source: string) =>
  `import { Effect } from "effect"\n${source}`

ruleTester("ts").run("prefer-predicate-is-tagged", preferPredicateIsTagged, {
  valid: [
    ...[
      'export const isCreated = (event: Event) => event._tag === "Created"',
      'export const different = (left: Event, right: Event) => left._tag === "Created" || right._tag === "Updated"',
      'export const pathMismatch = (event: Event, other: Event) => event.payload._tag === "Created" || other._tag === "Updated"',
      'export const loose = (event: Event) => event._tag == "Created" || event._tag == "Updated"',
      'export const mixed = (event: Event) => event._tag === "Created" || event.force',
      'export const both = (event: Event) => event._tag === "Created" && event._tag === "Updated"',
      'export const isKnown = Predicate.or(Predicate.isTagged("Created"), Predicate.isTagged("Updated"))',
    ].map((code) => inEffectFile(code)),
    'export const isKnown = (event: Event) => event._tag === "Created" || event._tag === "Updated"',
    `const Effect = { catchIf: (...args: unknown[]) => args }
     export const shadowed = Effect.catchIf((error: Failure) => error._tag === "A" || error._tag === "B", recover)`,
  ].map((code) => ({ code, filename })),
  invalid: [
    ...[
      'export const isKnown = (event: Event) => event._tag === "Created" || event._tag === "Updated"',
      'export const reversed = (event: Event) => "Created" === event.payload._tag || event.payload._tag === "Updated"',
      'export const three = (event: Event) => event._tag === "Created" || event._tag === "Updated" || event._tag === "Deleted"',
      'export const handler = Effect.catchIf(isFailure, (error: Failure) => Effect.succeed(error._tag === "A" || error._tag === "B"))',
      'export const recovered = Effect.catchIf((error: Failure) => error._tag === "A" || error._tag === "B", recover)',
    ].map((code) => inEffectFile(code)),
    `import * as E from "effect"
     export const isKnown = (event: Event) => event._tag === "Created" || event._tag === "Updated"`,
    `import { Predicate as P } from "effect"
     export const isKnown = (event: Event) => event._tag === "Created" || event._tag === "Updated"`,
  ].map((code) => ({ code, filename, errors: [{ messageId: "isTagged" }] })),
})
