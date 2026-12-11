import { ruleTester } from "../../../../test/rule-tester.ts"
import { noInstanceof } from "./no-instanceof.ts"

const errors = [{ messageId: "instanceof" }]

ruleTester("ts").run("no-instanceof", noInstanceof, {
  valid: [
    "export const failed = (cause: unknown) => cause instanceof Error",
    "export const failed = (cause: unknown) => cause instanceof TypeError",
    "class HttpError extends Error {}\nexport const failed = (cause: unknown) => cause instanceof HttpError",
    "class TimeoutException extends Error {}\nexport const failed = (cause: unknown) => cause instanceof TimeoutException",
    "export const isList = (value: unknown) => value instanceof Array",
    "export const isText = (value: unknown) => value instanceof String",
    {
      name: "the nearest legitimate pattern: a discriminant check",
      code: "interface User { readonly _tag: 'User' }\nexport const isUser = (value: { readonly _tag: string }): value is User => value._tag === 'User'",
    },
  ],
  invalid: [
    "class User {}\nexport const isUser = (value: unknown) => value instanceof User",
    "export const isDate = (value: unknown) => value instanceof Date",
    "export const isMap = (value: unknown) => value instanceof Map",
    "declare const dom: { HTMLElement: new () => object }\nexport const isElement = (value: unknown) => value instanceof dom.HTMLElement",
    {
      name: "an error class reached through a member is not exempt, as upstream",
      code: "declare const errors: { NotFoundError: new () => Error }\nexport const failed = (cause: unknown) => cause instanceof errors.NotFoundError",
    },
    {
      name: "a global error class read off globalThis is not exempt",
      code: "export const failed = (cause: unknown) => cause instanceof globalThis.TypeError",
    },
    {
      name: "a local class shadowing a builtin name is not the builtin",
      code: "class Array {}\nexport const isLocal = (value: unknown) => value instanceof Array",
    },
    {
      name: "an aliased import",
      code: "import { Temporal as Time } from 'temporal-polyfill'\nexport const isInstant = (value: unknown) => value instanceof Time.Instant",
    },
    {
      name: "a namespace import",
      code: "import * as Schema from 'schema'\nexport const isClass = (value: unknown) => value instanceof Schema.Class",
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, errors } : { ...test, errors }
  ),
})
