import { describe, expect, it } from "vitest"

import { findingsOf, lintProject } from "../oxlint.ts"

const CONFIG = `import { typescript } from "dahaleez-oxlint-config/typescript"
import { defineConfig } from "oxlint"

export default defineConfig({ extends: [typescript()], env: typescript().env })
`

/**
 * One behavior per file: a rule the entry sets, a file scope that lifts one
 * (JavaScript, TypeScript, tests, `.d.ts`, config files), or a file that must
 * stay clean. `clean.ts`, `unsafe.js`, `runner.d.ts` (with an `any`),
 * `vite.config.ts`, `route.ts` (a partial union with a `default`), and the
 * `*.e2e.ts`, `*.integration.ts` and `e2e/` twins of `assertion.ts` report
 * nothing.
 */
const FILES = {
  "src/refund.ts": `// business-decision: Merchant contracts cap refunds at 30 days.
export const refundDays = 30
`,
  "src/technical.ts": `// why: Avoid recalculating this constant.
export const total = 42
`,
  "src/fact.ts": `// what: The API expects a number here.
export const count = 10
`,
  "src/clean.ts": `export interface User {
  readonly id: string
  readonly name: string
}

export const greet = (user: User): string => \`Hello, \${user.name}\`
`,
  "src/nullish.ts": `export const isMissing = (value: string | null): boolean => value == null
`,
  "src/executor.ts": `export const later = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 10))
`,
  "src/console.ts": `export const report = (message: string): void => {
  console.info(message)
}
`,
  "src/warning.ts": `// TODO: name the retry budget
export const retries = 3
`,
  "src/namespace.ts": `import * as users from "./clean.ts"

export const hello = (name: string): string => users.greet({ id: "1", name })
`,
  "src/type-import.ts": `import { greet, type User } from "./clean.ts"

export const welcome = (user: User): string => greet(user)
`,
  "src/self.ts": `import { value as imported } from "./self.ts"

export const value = 42

export const read = (): number => imported
`,
  "src/throw.ts": `export const fail = (): never => {
  throw "failure"
}
`,
  "src/throw.js": `export const fail = () => {
  throw "failure"
}
`,
  "src/globals.js": `export const cwd = process.cwd()
export const missing = undeclared
`,
  "src/unsafe.js": `export const read = (input) => input.nested.value
`,
  "src/instance.ts": `export const isMap = (value: unknown): boolean => value instanceof Map

export const isTypeError = (value: unknown): boolean => value instanceof TypeError
`,
  "src/spacing.ts": `export const total = (amount: number): number => {
  const tax = amount * 0.15
  return amount + tax
}
`,
  "src/spread.ts": `export interface Options {
  readonly name: string
  readonly level?: string
}

export const options = (verbose: boolean): Options => ({
  name: "app",
  ...(verbose ? { level: "debug" } : {}),
})
`,
  "src/switch.ts": `export type Mode = "read" | "write"

export const weight = (mode: Mode): number => {
  switch (mode) {
    case "read":
      return 1
    case "write":
      return 2
    default:
      return 0
  }
}

export const code = (status: number): string => {
  switch (status) {
    case 200:
      return "ok"
  }

  return "unknown"
}
`,
  "src/assertion.ts": `export const sure = (value: string | undefined): string => value!
`,
  "src/user.e2e.ts": `export const sure = (value: string | undefined): string => value!
`,
  "src/user.integration.ts": `export const sure = (value: string | undefined): string => value!
`,
  "src/runner.d.ts": `declare const test: {
  readonly only: (name: string, body: () => void) => void
}
declare const fixture: any
`,
  "src/e2e/checkout.ts": `export const sure = (value: string | undefined): string => value!
`,
  "src/floating.ts": `declare const load: () => Promise<number>

export const start = (): void => {
  load()
}
`,
  "src/parse.test.ts": `const read = JSON.parse("null")

read()
`,
  "src/route.ts": `export type Route = "home" | "settings" | "profile"

export const title = (route: Route): string => {
  switch (route) {
    case "home":
      return "Home"
    default:
      return "Account"
  }
}
`,
  "src/focused.test.ts": `test.only("runs alone", () => {})
`,
  "src/compile.ts": `export const count: number = "three"
`,
  "src/numbers.ts": `export const budget = 1000000
`,
  "src/pipeline.ts": `export const lengths = (words: ReadonlyArray<string>): ReadonlyArray<number> =>
  words.filter((word) => word !== "").map((word) => word.length)
`,
  "vite.config.ts": `export default { root: "src" }
`,
}

describe("typescript()", () => {
  it("reports exactly the findings its rules and file scopes produce", async () => {
    const diagnostics = await lintProject({ config: CONFIG, files: FILES })
    expect(findingsOf(diagnostics)).toStrictEqual([
      "src/assertion.ts typescript(no-non-null-assertion)",
      "src/compile.ts typescript(TS2322)",
      "src/console.ts eslint(no-console)",
      "src/executor.ts eslint(no-promise-executor-return)",
      "src/fact.ts @dahaleez/typescript(no-comments)",
      "src/floating.ts typescript(no-floating-promises)",
      "src/focused.test.ts @dahaleez/typescript(no-focused-tests)",
      "src/globals.js eslint(no-undef)",
      "src/instance.ts @dahaleez/typescript(no-instanceof)",
      "src/namespace.ts import(no-namespace)",
      "src/nullish.ts eslint(eqeqeq)",
      "src/numbers.ts unicorn(numeric-separators-style)",
      "src/parse.test.ts typescript(no-unsafe-call)",
      "src/pipeline.ts @dahaleez/typescript(no-array-filter-map)",
      "src/self.ts import(no-cycle)",
      "src/self.ts import(no-self-import)",
      "src/spacing.ts @dahaleez/typescript(require-readable-spacing)",
      "src/spread.ts @dahaleez/typescript(no-conditional-empty-object-spread)",
      "src/switch.ts typescript(switch-exhaustiveness-check)",
      "src/switch.ts typescript(switch-exhaustiveness-check)",
      "src/technical.ts @dahaleez/typescript(no-comments)",
      "src/throw.js typescript(only-throw-error)",
      "src/throw.ts typescript(only-throw-error)",
      "src/type-import.ts import(consistent-type-specifier-style)",
      "src/warning.ts @dahaleez/typescript(no-comments)",
      "src/warning.ts eslint(no-warning-comments)",
    ])
  })
})
