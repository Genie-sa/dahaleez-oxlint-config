import { ruleTester } from "../../../../test/rule-tester.ts"
import { noUnknownTypeAliases } from "./no-unknown-type-aliases.ts"

const filename = "packages/core/src/x.ts"
const untyped = { dahaleez: { typeAware: false } }
const error = (alias: string) => ({
  messageId: "unknownAlias",
  data: { alias },
})

ruleTester("ts").run("no-unknown-type-aliases", noUnknownTypeAliases, {
  valid: [
    "type User = { readonly id: string; readonly meta: unknown }",
    "type Alias = string\ntype UserId = Alias",
    "type Payload = string | number",
    "type Box<T> = { readonly value: T }\ntype Payload = Box<unknown>",
    "type Identity<T> = T",
    "type Fetch = (url: string) => Promise<unknown>",
    'import { Schema } from "effect"\nconst Payload = Schema.Struct({ id: Schema.String })\ntype Payload = typeof Payload.Type',
  ].map((code) => ({ code, filename })),
  invalid: [
    { code: "type Alias = unknown", errors: [error("Alias")] },
    {
      code: "type UnknownValue = unknown\ntype Alias = UnknownValue",
      errors: [error("UnknownValue"), error("Alias")],
    },
    { code: "type Payload = string | unknown", errors: [error("Payload")] },
    {
      name: "typed: a generic alias instantiated with unknown",
      code: "type Identity<T> = T\ntype Payload = Identity<unknown>",
      errors: [error("Payload")],
    },
    {
      name: "typed: an imported alias of unknown",
      code: 'import { Schema } from "effect"\ntype Anything = typeof Schema.Unknown.Type',
      errors: [error("Anything")],
    },
    {
      code: "export function outer() { type Payload = unknown; return 1 as Payload }",
      errors: [error("Payload")],
    },
    {
      name: "without types a generic alias resolves its argument",
      code: "type Identity<T> = T\ntype Payload = Identity<unknown>",
      settings: untyped,
      errors: [error("Payload")],
    },
    {
      name: "without types the local alias chain still resolves",
      code: "type Inner = unknown\ntype Outer = number | Inner",
      settings: untyped,
      errors: [error("Inner"), error("Outer")],
    },
  ].map((test) => ({ ...test, filename })),
})
