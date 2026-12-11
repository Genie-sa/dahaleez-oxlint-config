import { ruleTester } from "../../../../test/rule-tester.ts"
import { noHandRolledTypeGuards } from "./no-hand-rolled-type-guards.ts"

const filename = "packages/core/src/x.ts"

const flagged = (code: string, name: string, suggestion: string) => ({
  code,
  filename,
  errors: [{ messageId: "handRolled", data: { name, suggestion } }],
})

ruleTester("ts").run("no-hand-rolled-type-guards", noHandRolledTypeGuards, {
  valid: [
    "const isTerminal = (run: Run): run is TerminalRun => run.status !== 'running'",
    "const isText = (chunk: string | Uint8Array): chunk is string => typeof chunk === 'string'",
    "const isString = (field: Field) => field.kind === 'string'",
    "function isArray(column: Column): boolean { return column.many }",
    "const isAdmin = (user: User): boolean => user.role === 'admin'",
    "const isRunId = (u: unknown): u is RunId => typeof u === 'string'",
    "const isStrings = (u: unknown): u is string[] => Array.isArray(u)",
    "const isNamed = (u: unknown): u is { id: string } => typeof u === 'object'",
    "const isNonsense = (u: unknown) => u === 'nonsense'",
    "function assertString(u: unknown): asserts u is string { if (typeof u !== 'string') throw new TypeError() }",
    "const isString = (u: unknown): asserts u is string => {}",
    "class Box { isString(this: unknown): this is string { return true } }",
    "const isEqual = (left: unknown, right: unknown) => left === right",
    `import { Predicate } from "effect"
     export const isString = Predicate.isString`,
  ].map((code) => ({ code, filename })),
  invalid: [
    flagged(
      "function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }",
      "isRecord",
      "Predicate.isObject"
    ),
    flagged(
      "const isString = (u: unknown): u is string => typeof u === 'string'",
      "isString",
      "Predicate.isString"
    ),
    flagged(
      "const looksLikeObject = (u: unknown): u is object => typeof u === 'object'",
      "looksLikeObject",
      "Predicate.isObjectKeyword"
    ),
    flagged(
      "const narrows = (input: unknown): input is { readonly [key: string]: unknown } => true",
      "narrows",
      "Predicate.isObject"
    ),
    flagged(
      "const narrows = (input: unknown): input is { id: unknown; name?: unknown } => true",
      "narrows",
      "Predicate.hasProperty"
    ),
    flagged(
      "const narrows = (input: unknown): input is ReadonlyArray<unknown> => true",
      "narrows",
      "Array.isArray"
    ),
    flagged(
      "const narrows = (input: unknown): input is readonly unknown[] => true",
      "narrows",
      "Array.isArray"
    ),
    flagged(
      "const narrows = (input: unknown): input is Function => true",
      "narrows",
      "Predicate.isFunction"
    ),
    flagged(
      "const narrows = (input: unknown): input is bigint => true",
      "narrows",
      "Predicate.isBigInt"
    ),
    flagged(
      "export const isPlainObject = function (value) { return check(value) }",
      "isPlainObject",
      "Predicate.isObject"
    ),
    flagged(
      "const isDefined = (value: any) => value !== undefined",
      "isDefined",
      "Predicate.isNotUndefined"
    ),
    flagged(
      "const isNotDefined = (value: unknown) => value === undefined",
      "isNotDefined",
      "Predicate.isUndefined"
    ),
    flagged(
      "const isNonNullish = (value: unknown) => value != null",
      "isNonNullish",
      "Predicate.isNotNullish"
    ),
    flagged(
      "const isNotNull = (value: unknown) => value !== null",
      "isNotNull",
      "Predicate.isNotNull"
    ),
    flagged(
      "const isNonEmptyString = (value: unknown) => typeof value === 'string' && value.length > 0",
      "isNonEmptyString",
      "Schema.is(Schema.NonEmptyString)"
    ),
    flagged(
      "const isNotString = (value: unknown) => typeof value !== 'string'",
      "isNotString",
      "Predicate.not(Predicate.isString)"
    ),
    flagged(
      "const isPromise = (value: unknown) => value instanceof Promise",
      "isPromise",
      "Predicate.isPromise"
    ),
  ],
})
