import { ruleTester } from "../../../../test/rule-tester.ts"
import { noChainedTypeAssertions } from "./no-chained-type-assertions.ts"

const errors = [{ messageId: "chained" }]

ruleTester().run("no-chained-type-assertions", noChainedTypeAssertions, {
  valid: [
    "declare const value: unknown\nexport const text = value as string",
    "export const point = { x: 1 } as const",
    {
      name: "a chain of const assertions only",
      code: "export const point = ({ x: 1 } as const) as const",
    },
    {
      name: "satisfies is not an assertion",
      code: "export const point = { x: 1 } satisfies { x: number } as { x: number }",
    },
    {
      name: "two assertions on different values",
      code: "declare const a: unknown\ndeclare const b: unknown\nexport const pair = [a as string, b as number]",
    },
    "declare const value: string | undefined\nexport const text = value! as string",
  ],
  invalid: [
    "declare const value: number\nexport const text = value as unknown as string",
    "declare const value: number\nexport const text = <string>(<unknown>value)",
    "declare const value: number\nexport const text = <string>(value as unknown)",
    {
      name: "a const assertion inside a widening chain",
      code: "export const point = ({ x: 1 } as const) as { x: number }",
    },
    {
      name: "a non-null assertion between the links",
      code: "declare const value: number | undefined\nexport const text = (value as unknown)! as string",
    },
    {
      name: "three links report once",
      code: "declare const value: number\nexport const text = value as unknown as object as string",
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, errors } : { ...test, errors }
  ),
})
