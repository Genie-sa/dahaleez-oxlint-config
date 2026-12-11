import { ruleTester } from "../../../../test/rule-tester.ts"
import { noConditionalEmptyObjectSpread } from "./no-conditional-empty-object-spread.ts"

const errors = [{ messageId: "emptyBranch" }]

ruleTester().run(
  "no-conditional-empty-object-spread",
  noConditionalEmptyObjectSpread,
  {
    valid: [
      "declare const base: { a: number }\nexport const copy = { ...base }",
      "declare const extra: { a: number } | undefined\nexport const merged = { ...extra }",
      "declare const options: { a: number } | undefined\nexport const merged = { ...(options ?? {}) }",
      {
        name: "both branches carry fields",
        code: "declare const flag: boolean\nexport const merged = { ...(flag ? { a: 1 } : { b: 2 }) }",
      },
      {
        name: "an array spread is out of scope",
        code: "declare const flag: boolean\nexport const items = [...(flag ? [] : [1])]",
      },
      {
        name: "the field added in an if",
        code: "declare const name: string | undefined\nconst user: { id: number; name?: string } = { id: 1 }\nif (name !== undefined) { user.name = name }\nexport { user }",
      },
    ],
    invalid: [
      "declare const name: string | undefined\nexport const user = { id: 1, ...(name === undefined ? {} : { name }) }",
      "declare const name: string | undefined\nexport const user = { id: 1, ...(name !== undefined ? { name } : {}) }",
      {
        name: "an empty object under a type wrapper",
        code: "declare const flag: boolean\nexport const user = { ...(flag ? ({} as { a?: number }) : { a: 1 }) }",
      },
      {
        name: "the conditional under a type wrapper",
        code: "declare const flag: boolean\nexport const user = { ...((flag ? {} : { a: 1 }) as { a?: number }) }",
      },
    ].map((test) =>
      typeof test === "string" ? { code: test, errors } : { ...test, errors }
    ),
  }
)
