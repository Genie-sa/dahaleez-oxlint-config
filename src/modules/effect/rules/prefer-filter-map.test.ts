import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferFilterMap } from "./prefer-filter-map.ts"

const imports = 'import { Array as Arr } from "effect"\n'
const errors = [{ messageId: "filterMap" }]

ruleTester().run("prefer-filter-map", preferFilterMap, {
  valid: [
    `${imports}Arr.flatMap(rows, row => row.children)`,
    `${imports}Arr.flatMap(rows, row => row.ok ? [row, row] : [])`,
    `${imports}Arr.flatMap(rows, row => row.ok ? [...row.children] : [])`,
    `${imports}Arr.flatMap(rows, (row, i) => row.ok ? [i] : [])`,
    `${imports}Arr.flatMap(rows, row => row.ok ? [,] : [])`,
    `${imports}rows.flatMap(row => row.ok ? [row] : [])`,
    `${imports}const run = (Arr) => Arr.flatMap(rows, row => row.ok ? [row] : [])`,
  ],
  invalid: [
    {
      code: `${imports}Arr.flatMap(rows, row => row.ok ? [row.id] : [])`,
      errors,
    },
    {
      code: 'import * as E from "effect"\nE.Array.flatMap(row => { return row.skip ? [] : [row] })',
      errors,
    },
    {
      code: 'import { flatMap as bind } from "effect/Array"\nbind(rows, row => row.ok ? [row] : [])',
      errors,
    },
  ],
})
