import { ruleTester } from "../../../../test/rule-tester.ts"
import { noArraySort } from "./no-array-sort.ts"

const filename = "packages/core/src/x.ts"
const untyped = { dahaleez: { typeAware: false } }
const errors = [{ messageId: "noArraySort" }]

ruleTester("ts").run("no-array-sort", noArraySort, {
  valid: [
    {
      code: `import * as Arr from "effect/Array"
       import * as Order from "effect/Order"
       export const first = Arr.sort([2, 1], Order.Number)
       export const last = Arr.sort(Order.Number)`,
    },
    {
      code: `import { Array as Arr, Order } from "effect"
       export const first = Arr.sort([2, 1], Order.Number)`,
    },
    { code: "export const sorted = [2, 1].toSorted((a, b) => a - b)" },
    {
      name: "a custom sort is not an array's",
      code: 'declare const table: { sort(column: string): void }\ntable.sort("name")',
    },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    {
      code: "export const sorted = (rows: Array<number>) => rows.sort((a, b) => a - b)",
    },
    {
      name: "a local named Arr is not the module",
      code: "const Arr = [2, 1]\nexport const sorted = Arr.sort()",
    },
    {
      name: "without types any sort reports",
      code: 'declare const table: { sort(column: string): void }\ntable.sort("name")',
      settings: untyped,
    },
  ].map((test) => ({ ...test, filename, errors })),
})
