import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferNamedCombinators } from "./prefer-named-combinators.ts"

const imports = 'import { Effect, Option, Result, identity } from "effect"\n'
const invalid = (code: string, replacement: string) => ({
  code: `${imports}${code}`,
  errors: [{ messageId: "named", data: { replacement } }],
})

ruleTester().run("prefer-named-combinators", preferNamedCombinators, {
  valid: [
    `${imports}Option.getOrNull(item)`,
    `${imports}Option.match(item, { onNone: () => null, onSome: x => other.name })`,
    `${imports}Option.match(item, { onNone: () => [], onSome: x => [other] })`,
    `${imports}Option.match(item, { onNone: () => null, onSome: x => { log(x); return x } })`,
    `${imports}Option.match(item, { onNone: async () => null, onSome: x => x })`,
    `${imports}Option.match(item, { onNone: () => null, onSome: x => x, ...overrides })`,
    `${imports}const f = (undefined) => Option.match(item, { onNone: () => undefined, onSome: x => x })`,
    `${imports}const f = (Option) => Option.match(item, { onNone: () => null, onSome: x => x })`,
    `${imports}Result.match(item, { onFailure: e => Effect.fail(wrap(e)), onSuccess: x => Effect.succeed(convert(x)) })`,
    `${imports}const f = (Effect) => Result.match(item, { onFailure: Effect.fail, onSuccess: Effect.succeed })`,
    `${imports}Result.match(item, { onFailure: Effect.succeed, onSuccess: Effect.fail })`,
  ],
  invalid: [
    invalid(
      "Option.match(item, { onNone: () => null, onSome: x => x.name })",
      "pipe(…, Option.map(…), Option.getOrNull)"
    ),
    invalid(
      "Option.match(item, { onNone: () => [], onSome: x => [convert(x)] })",
      "pipe(…, Option.map(…), Option.toArray)"
    ),
    invalid(
      "Result.match(item, { onFailure: e => Effect.fail(wrap(e)), onSuccess: Effect.succeed })",
      "pipe(…, Result.mapError(…), Effect.fromResult)"
    ),
    invalid(
      'import { identity as id } from "effect/Function"\nOption.match(item, { onNone: () => null, onSome: id })',
      "Option.getOrNull"
    ),
    invalid(
      "Option.match(item, { onNone: () => null, onSome: x => x })",
      "Option.getOrNull"
    ),
    invalid(
      "Option.match({ onSome: identity, onNone: () => undefined })",
      "Option.getOrUndefined"
    ),
    invalid(
      'import { Option as O } from "effect"\nO.match(item, { onSome: x => [x], onNone: () => [] })',
      "Option.toArray"
    ),
    invalid(
      'import * as E from "effect"\nE.Result.match(item, { onFailure: E.Effect.fail, onSuccess: E.Effect.succeed })',
      "Effect.fromResult"
    ),
    invalid(
      "Result.match({ onFailure: err => Effect.fail(err), onSuccess: x => { return Effect.succeed(x) } })",
      "Effect.fromResult"
    ),
    invalid(
      "Result.match(item, { onFailure: () => null, onSuccess: x => x })",
      "Result.getOrNull"
    ),
    invalid(
      'import { match as fold } from "effect/Result"\nfold({ onFailure: () => undefined, onSuccess: x => x })',
      "Result.getOrUndefined"
    ),
  ],
})
