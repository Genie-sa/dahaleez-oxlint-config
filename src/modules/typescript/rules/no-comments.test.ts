import { ruleTester } from "../../../../test/rule-tester.ts"
import { noComments } from "./no-comments.ts"

const filename = "packages/core/src/x.tsx"
const markerOfBodyLength = (length: number): string =>
  `// what: ${"x".repeat(length - 6)}`
const fact = "// what: Android 14 rejects a zero-length payload here"
const otherFact = "// what: the vendor SDK caps the retry window at 30 seconds"
const thirdFact =
  "// what: iOS 17 reports a stale safe-area inset for one frame"
const why = "// why: rendered per list row, so the compiler cannot hoist it"

ruleTester("tsx").run("no-comments", noComments, {
  valid: [
    {
      name: "a business policy that explains a limit",
      code: "// business-decision: Merchant contracts cap refunds at 30 days.\nexport const refundDays = 30",
    },
    {
      name: "a business decision in Arabic",
      code: "// business-decision: تنتهي مهلة الاسترجاع بعد ثلاثين يوماً حسب العقد\nexport const refundDays = 30",
    },
    {
      name: "a file with no comments",
      code: "export const Counter = () => <button>{1}</button>\n",
    },
    {
      name: "a TypeScript directive",
      code: "// @ts-expect-error the upstream types are wrong\nexport const value: string = 1\n",
    },
    {
      name: "a block directive after its gutter",
      code: '/** @type {import("oxlint").Config} */\nexport const config = {}\n',
    },
    {
      name: "an oxlint directive",
      code: "// oxlint-disable-next-line typescript/no-explicit-any -- the fixture is any\nexport const parse = (input: any) => input\n",
    },
    {
      name: "an eslint directive in a block",
      code: "/* eslint-disable no-console -- logging is the product */\nexport {}\n",
    },
    {
      name: "a triple-slash reference",
      code: '/// <reference types="vite/client" />\nexport {}\n',
    },
    {
      name: "a coverage directive",
      code: "/* istanbul ignore next */\nexport const unreachable = () => 0\n",
    },
    {
      name: "a shebang is not a comment",
      code: "#!/usr/bin/env node\nexport const main = () => 0\n",
    },
    {
      name: "a fact of exactly the minimum length",
      options: [{ allowTechnical: true }],
      code: "// what: iOS 17 bug\nexport const inset = 1\n",
    },
    {
      name: "a marker of exactly the maximum length",
      options: [{ allowTechnical: true }],
      code: `${markerOfBodyLength(120)}\nexport const inset = 1\n`,
    },
    {
      name: "markers match case-insensitively",
      options: [{ allowTechnical: true }],
      code: "// WHAT: Android 14 rejects a zero-length payload here\nexport const payload = [0]\n// WHY: rendered per list row, so it cannot be hoisted\nexport const row = 1\n",
    },
    {
      name: "two separated facts sit on the default budget",
      options: [{ allowTechnical: true }],
      code: `${fact}\nexport const payload = [0]\n\n${otherFact}\nexport const retry = 30\n`,
    },
    {
      name: "three facts under a raised budget",
      options: [{ allowTechnical: true, budget: 3 }],
      code: `${fact}\nexport const a = 1\n\n${otherFact}\nexport const b = 2\n\n${thirdFact}\nexport const c = 3\n`,
    },
    {
      name: "why: lines never count against the budget",
      options: [{ allowTechnical: true, budget: 0 }],
      code: `${why}\nexport const A = 1\n\n${why}\nexport const B = 2\n\n${why}\nexport const C = 3\n`,
    },
    {
      name: "a why: line above a directive is not stacked on it",
      options: [{ allowTechnical: true }],
      code: `${why}\n// oxlint-disable-next-line no-console -- printing is the product\nconsole.log(1)\n`,
    },
    {
      name: "escapeHatch false keeps tool directives",
      options: [{ escapeHatch: false }],
      code: "// oxlint-disable-next-line typescript/no-explicit-any -- the fixture is any\nexport const parse = (input: any) => input\n",
    },
    {
      name: "jsdoc allow keeps blocks attached to value declarations",
      options: [{ jsdoc: "allow" }],
      code: `/** The client every request goes through. */
import { client } from "./client"

/** Formats a price for display. */
export const formatPrice = (value: number) => String(value)

/** How long a retry waits. */
const retryWindowMs = 30_000

/** The exported client. */
export { client as apiClient, retryWindowMs }
`,
    },
    {
      name: "jsdoc allow keeps blocks attached to type and class members",
      options: [{ jsdoc: "allow" }],
      code: `/** Props for the price row. */
export interface PriceProps {
  /** The amount in minor units. */
  readonly amount: number
  /** Formats the amount. */
  format(): string
}

/** A theme name. */
export type Theme = "light" | "dark"

/** A cache of formatters. */
export class FormatterCache {
  /** The backing map. */
  private readonly entries = new Map<string, string>()

  /** Reads one entry. */
  get(locale: string) {
    return this.entries.get(locale)
  }
}

export const handlers = {
  /** Called once the request settles. */
  onSettled: () => undefined,
}
`,
    },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    ...[
      why,
      fact,
      "// @typescript is a language",
      "// oxlint-disabled for now",
    ].map((comment) => ({
      code: `${comment}\nexport const limit = 30`,
      errors: [{ messageId: "refactor" }],
    })),
    {
      name: "a block decision",
      code: "/* business-decision: Merchant contracts cap refunds at 30 days. */",
      errors: [{ messageId: "blockMarker" }],
    },
    {
      name: "an empty decision",
      code: "// business-decision:",
      errors: [{ messageId: "refactor" }],
    },
    {
      name: "a short decision",
      code: "// business-decision: policy",
      errors: [{ messageId: "shortFact" }],
    },
    {
      name: "a placeholder decision",
      code: "// business-decision: TBD after review",
      errors: [{ messageId: "decision" }],
    },
    {
      name: "stacked decisions",
      code: "// business-decision: Trial accounts expire after 15 days.\n// business-decision: Extensions require approval.",
      errors: [{ messageId: "stacked" }],
    },
    {
      name: "closed mode rejects business decisions",
      options: [{ escapeHatch: false }],
      code: "// business-decision: Merchant contracts cap refunds at 30 days.",
      errors: [{ messageId: "refactorClosed" }],
    },
    {
      name: "a line comment narrating the code",
      code: "export const total = (items: number[]) => {\n  // add up every line item\n  return items.length\n}\n",
      errors: [{ messageId: "refactor", line: 2 }],
    },
    {
      name: "a plain block comment",
      code: '/* the vendor ships this as a string */\nexport const version = "1.0.0"\n',
      errors: [{ messageId: "refactor", line: 1 }],
    },
    {
      name: "a trailing comment reports at its own column",
      code: "export const retryWindowMs = 30_000 // thirty seconds\n",
      errors: [{ messageId: "refactor", line: 1 }],
    },
    {
      name: "an empty comment is still prose",
      code: "//\nexport const flag = true\n",
      errors: [{ messageId: "refactor" }],
    },
    {
      name: "JSDoc reports by default",
      code: "/** Formats a price for display. */\nexport const formatPrice = (value: number) => String(value)\n",
      errors: [{ messageId: "refactor" }],
    },
    {
      name: "jsdoc report is the explicit default",
      options: [{ jsdoc: "report" }],
      code: "/** Formats a price for display. */\nexport const formatPrice = (value: number) => String(value)\n",
      errors: [{ messageId: "refactor" }],
    },
    {
      name: "jsdoc allow still reports a block above a statement",
      options: [{ jsdoc: "allow" }],
      code: "/** Warms the cache. */\nwarmCache()\n\nexport const ready = true\n",
      errors: [{ messageId: "floatingJsdoc", line: 1 }],
    },
    {
      name: "jsdoc allow reports a block with nothing after it",
      options: [{ jsdoc: "allow" }],
      code: "export const ready = true\n\n/** Everything above is the public surface. */\n",
      errors: [{ messageId: "floatingJsdoc", line: 3 }],
    },
    {
      name: "jsdoc allow reports a block separated from its declaration by a comment",
      options: [{ jsdoc: "allow" }],
      code: "/** Formats a price. */\n// still deciding on the currency\nexport const formatPrice = (value: number) => String(value)\n",
      errors: [
        { messageId: "floatingJsdoc", line: 1 },
        { messageId: "refactor", line: 2 },
      ],
    },
    {
      name: "jsdoc allow does not cover a block that merely holds an asterisk",
      options: [{ jsdoc: "allow" }],
      code: "/* the width times the scale * 2 */\nexport const width = 4\n",
      errors: [{ messageId: "refactor" }],
    },
    ...[
      "// what:\nexport const flag = true\n",
      "// what the vendor does with an empty payload\nexport const payload = [0]\n",
      "// note what: the vendor caps the retry window\nexport const retry = 30\n",
      "// disable-eslint for the line below\nexport const flag = true\n",
      "// remember to add eslint-disable here once the codemod lands\nexport const flag = true\n",
      "// whying about this later\nexport const row = 1\n",
    ].map((code) => ({ code, errors: [{ messageId: "refactor" }] })),
    {
      name: "a fact one character under the minimum",
      options: [{ allowTechnical: true }],
      code: "// what: iOS17 bug\nexport const inset = 1\n",
      errors: [{ messageId: "shortFact" }],
    },
    {
      name: "a short why: line",
      options: [{ allowTechnical: true }],
      code: "// why: short\nexport const row = 1\n",
      errors: [{ messageId: "shortFact" }],
    },
    {
      name: "a marker one character over the maximum",
      options: [{ allowTechnical: true }],
      code: `${markerOfBodyLength(121)}\nexport const inset = 1\n`,
      errors: [{ messageId: "longMarker" }],
    },
    {
      name: "a marker in a block comment",
      options: [{ allowTechnical: true }],
      code: "/* why: rendered per list row, so the compiler cannot hoist it */\nexport const row = 1\n",
      errors: [{ messageId: "blockMarker" }],
    },
    {
      name: "a marker in a JSDoc block, even with jsdoc allowed",
      options: [{ allowTechnical: true, jsdoc: "allow" }],
      code: `/**\n * ${fact.slice(3)}\n */\nexport const payload = [0]\n`,
      errors: [{ messageId: "blockMarker" }],
    },
    {
      name: "stacked markers report all but the first",
      options: [{ allowTechnical: true }],
      code: `${fact}\n${why}\nexport const payload = [0]\n`,
      errors: [{ messageId: "stacked", line: 2 }],
    },
    {
      name: "a marker under a trailing marker is stacked",
      options: [{ allowTechnical: true }],
      code: `export const payload = [0] ${fact}\n${otherFact}\nexport const retry = 30\n`,
      errors: [{ messageId: "stacked", line: 2 }],
    },
    {
      name: "three stacked facts report twice for stacking and once for the budget",
      options: [{ allowTechnical: true }],
      code: `${fact}\n${otherFact}\n${thirdFact}\nexport const payload = [0]\n`,
      errors: [
        { messageId: "stacked", line: 2 },
        { messageId: "stacked", line: 3 },
        { messageId: "overBudget", line: 3, data: { budget: 2, count: 3 } },
      ],
    },
    {
      name: "the fact past the budget reports once",
      options: [{ allowTechnical: true }],
      code: `${fact}\nexport const a = 1\n\n${otherFact}\nexport const b = 2\n\n${thirdFact}\nexport const c = 3\n\n${fact}\nexport const d = 4\n`,
      errors: [
        { messageId: "overBudget", line: 7, data: { budget: 2, count: 4 } },
      ],
    },
    {
      name: "a malformed fact never counts against the budget",
      options: [{ allowTechnical: true }],
      code: `// what: short\nexport const a = 1\n\n${otherFact}\nexport const b = 2\n\n${thirdFact}\nexport const c = 3\n`,
      errors: [{ messageId: "shortFact", line: 1 }],
    },
    {
      name: "budget zero rejects the first fact",
      options: [{ allowTechnical: true, budget: 0 }],
      code: `${fact}\nexport const payload = [0]\n`,
      errors: [{ messageId: "overBudget", data: { budget: 0, count: 1 } }],
    },
    {
      name: "escapeHatch false reports markers and JSDoc, whatever jsdoc says",
      options: [{ escapeHatch: false, jsdoc: "allow" }],
      code: `/** Formats a price. */\nexport const formatPrice = (value: number) => String(value)\n\n${why}\nexport const row = 1\n\n/* what: short */\nexport const payload = [0]\n`,
      errors: [
        { messageId: "refactorClosed", line: 1 },
        { messageId: "refactorClosed", line: 4 },
        { messageId: "refactorClosed", line: 7 },
      ],
    },
    {
      name: "a comment after a shebang is reviewed",
      code: "#!/usr/bin/env node\n// the entry point boots the server\nexport const main = () => 0\n",
      errors: [{ messageId: "refactor", line: 2 }],
    },
  ].map((test) => ({ ...test, filename })),
})
