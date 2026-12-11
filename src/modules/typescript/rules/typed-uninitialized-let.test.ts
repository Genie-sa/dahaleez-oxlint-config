import { ruleTester } from "../../../../test/rule-tester.ts"
import { typedUninitializedLet } from "./typed-uninitialized-let.ts"

const filename = "packages/core/src/x.ts"

ruleTester("ts").run("typed-uninitialized-let", typedUninitializedLet, {
  valid: [
    "let count = 0",
    "let count: number",
    "let total: number | undefined, done = false",
    "for (let index of [1, 2]) { use(index) }",
    "for (let key in record) { use(key) }",
    "const fixed = 1",
    "declare let ambient: string",
  ].map((code) => ({ code, filename })),
  invalid: [
    {
      code: "let count\ncount = 1",
      errors: [{ messageId: "untypedLet", data: { name: "count" } }],
    },
    {
      code: "let typed: number, untyped",
      errors: [{ messageId: "untypedLet", data: { name: "untyped" } }],
    },
    {
      code: "for (let index; ; ) { break }",
      errors: [{ messageId: "untypedLet", data: { name: "index" } }],
    },
  ].map((test) => ({ ...test, filename })),
})
