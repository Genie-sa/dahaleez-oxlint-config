import { ruleTester } from "../../../../test/rule-tester.ts"
import { noTestExports } from "./no-test-exports.ts"

const vitest = 'import { expect, it } from "vitest"\n'
const errors = [{ messageId: "testExport" }]

ruleTester("ts").run("no-test-exports", noTestExports, {
  valid: [
    {
      code: `${vitest}it("adds", () => expect(1 + 1).toBe(2))`,
      filename: "src/add.test.ts",
    },
    {
      code: `${vitest}export {}\nit("adds", () => expect(1).toBe(1))`,
      filename: "src/add.test.ts",
    },
    {
      name: "a support module may export",
      code: `${vitest}export const fixture = { id: 1 }`,
      filename: "src/test-support.ts",
    },
    {
      name: "a file that does not import vitest is not a vitest test",
      code: 'import { test } from "node:test"\nexport const shared = 1\ntest("x", () => {})',
      filename: "src/add.test.ts",
    },
  ],
  invalid: [
    {
      code: `${vitest}export const fixture = { id: 1 }`,
      filename: "src/add.test.ts",
      errors,
    },
    {
      code: 'import { it } from "@effect/vitest"\nexport function helper() { return 1 }',
      filename: "src/add.spec.tsx",
      errors,
    },
    {
      code: `${vitest}const helper = 1\nexport { helper }`,
      filename: "src/add.test.mts",
      errors,
    },
    { code: `${vitest}export default {}`, filename: "src/add.spec.ts", errors },
    {
      code: `${vitest}export * from "./helpers"`,
      filename: "src/add.test.ts",
      errors,
    },
    {
      code: `${vitest}export type Row = { id: number }`,
      filename: "src/add.test.ts",
      errors,
    },
    {
      code: `${vitest}export const seeded = 1`,
      filename: "src/checkout.integration.ts",
      errors,
    },
    {
      code: `${vitest}export const seeded = 1`,
      filename: "src/checkout.e2e.js",
      errors,
    },
  ],
})
