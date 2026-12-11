import { ruleTester } from "../../../../test/rule-tester.ts"
import { noLocaleCompare } from "./no-locale-compare.ts"

const filename = "packages/core/src/x.ts"

ruleTester("ts").run("no-locale-compare", noLocaleCompare, {
  valid: [
    `import { Order as O } from "effect"
     export const sorted = (names: Array<string>) => names.toSorted(O.String)`,
    'export const byLabel = (names: Array<string>) => names.toSorted(new Intl.Collator("ar").compare)',
    "export const compare = (a: string, b: string) => (a < b ? -1 : 1)",
    "export const named = { localeCompare: 1 }",
    "export const localeCompare = 1",
  ].map((code) => ({ code, filename })),
  invalid: [
    "export const sorted = (names: Array<string>) => names.toSorted((a, b) => a.localeCompare(b))",
    'export const order = "a".localeCompare("b")',
    'export const order = (a: string, b: string) => a["localeCompare"](b)',
    "export const compare = String.prototype.localeCompare",
    "export const optional = (a?: string) => a?.localeCompare('b')",
  ].map((code) => ({
    code,
    filename,
    errors: [{ messageId: "localeCompare" }],
  })),
})
