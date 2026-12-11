import { ruleTester } from "../../../../test/rule-tester.ts"
import { noWidenThenAssert } from "./no-widen-then-assert.ts"

const errors = [{ messageId: "widenThenAssert" }]

ruleTester("ts").run("no-widen-then-assert", noWidenThenAssert, {
  valid: [
    {
      name: "keeping the precise type on the binding",
      code: "interface User { readonly id: string }\ndeclare const input: User\nconst user: User = input\nexport const id = user.id",
    },
    {
      name: "parsing untrusted input: the value was never known",
      code: "declare const read: () => unknown\nconst raw: unknown = read()\nexport const n = raw as number",
    },
    {
      name: "asserting to another broad type",
      code: "const value: unknown = 1\nexport const same = value as object",
    },
    {
      name: "a let binding can change between widening and assertion",
      code: "let value: unknown = 1\nvalue = 'x'\nexport const n = value as number",
    },
    {
      name: "the assertion sits in another function",
      code: "const value: unknown = 1\nexport const read = () => value as number",
    },
    {
      name: "an object widening asserted to a primitive is not provably narrower",
      code: "const value: object = { a: 1 }\nexport const n = value as string",
    },
    {
      name: "a record widening asserted to an index-only record",
      code: "const value: Record<string, unknown> = { a: 1 }\nexport const all = value as { [key: string]: number }",
    },
    {
      name: "a local Record type shadows the global",
      code: "type Record<K extends string, V> = { [P in K]: V } & { brand: true }\ndeclare const input: Record<'a', unknown>\nconst value: Record<string, unknown> = input\nexport const typed = value as Record<string, number>",
    },
    {
      name: "a local named like the widened binding resolves to itself",
      code: "const value: unknown = 1\nexport const read = (value: string) => value as 'a'",
    },
    {
      name: "a local Record type shadows the global",
      code: "type Record<K, V> = { readonly key: K; readonly value: V }\nconst value: Record<string, unknown> = { key: 'a', value: 1 }\nexport const typed = value as { key: string; value: number }",
    },
    {
      name: "a Record type declared in the same function shadows the global",
      code: "export const run = () => { type Record<K, V> = { readonly key: K; readonly value: V }; const value: Record<string, unknown> = { key: 'a', value: 1 }; return value as { key: string; value: number } }",
    },
  ],
  invalid: [
    {
      name: "a value named Record leaves the global Record type",
      code: "export const Record = 2\nconst value: Record<string, unknown> = { a: Record }\nexport const typed = value as { a: number }",
      errors,
    },
    {
      name: "a Record type declared in an unrelated function leaves the global",
      code: "export const other = () => { type Record = string; const label: Record = 'a'; return label }\nconst value: Record<string, unknown> = { a: 1 }\nexport const typed = value as { a: number }",
      errors,
    },
    {
      name: "a literal widened to unknown and asserted back",
      code: "const value: unknown = 1\nexport const n = value as number",
      errors,
    },
    {
      name: "widening through an initializer assertion",
      code: "interface User { readonly id: string }\ndeclare const user: User\nconst value = user as unknown\nexport const back = value as User",
      errors,
    },
    {
      name: "an annotated const widened to object and asserted back to its type",
      code: "interface User { readonly id: string }\nconst user: User = { id: 'a' }\nconst value: object = user\nexport const back = value as User",
      errors,
    },
    {
      name: "object widening asserted to an object type",
      code: "const value: object = { a: 1 }\nexport const typed = value as { a: number }",
      errors,
    },
    {
      name: "record widening asserted to a record of known values",
      code: "const value: Readonly<Record<PropertyKey, unknown>> = { a: 1 }\nexport const typed = value as Record<string, number>",
      errors,
    },
    {
      name: "an index-signature literal widened then asserted to named fields",
      code: "const value: { [key: string]: any } = { a: 1 }\nexport const typed = <{ a: number }>value",
      errors,
    },
    {
      name: "inside one function",
      code: "export const run = (): number => { const value: unknown = [1]; return (value as Array<number>).length }",
      errors,
    },
  ],
})
