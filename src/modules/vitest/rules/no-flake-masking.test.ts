import { ruleTester } from "../../../../test/rule-tester.ts"
import { noFlakeMasking } from "./no-flake-masking.ts"

const vitest = 'import { it, test, vi } from "vitest"\n'
const config = 'import { defineConfig as configure } from "vitest/config"\n'
const retry = { messageId: "retry" }
const timeout = { messageId: "timeout" }
const options = [{ maxTimeoutMs: 2000 }]

ruleTester().run("no-flake-masking", noFlakeMasking, {
  valid: [
    `${config}configure({ test: { retry: process.env.CI ? 0 : undefined } })`,
    'import { it } from "@effect/vitest"; function run(it) { it.flakyTest(task) }',
    'import { flakyTest } from "other"; flakyTest(task)',
    'import { it } from "@effect/vitest"; it.prop("x", { retry: 1 }, fn)',

    `${vitest}it("x", { retry: 0, timeout: 10_000, repeats: 2 }, fn)`,
    `${vitest}test("x", fn, 5000); vi.setConfig({ retry: { count: 0 } })`,
    `${vitest}test.each({ retry: 3 }, { timeout: 99999 })("x", fn)`,
    `${vitest}test.extend("fixture", { timeout: 99999 }, fn)`,
    `${vitest}it("x", { retry: retries, timeout: fromEnv() }, fn)`,
    `${vitest}function run(test, vi) { test("x", { retry: 2 }, fn); vi.setConfig({ testTimeout: 90000 }) }`,
    'import { test } from "node:test"; test("x", { timeout: 30000 }, fn)',
    'import { it as check } from "@effect/vitest"; check.effect("x", fn, 2000)',
    'import * as v from "vitest"; v.it("x", fn, 10_000)',
    'const it = makeRunner(); it("x", fn, 30000)',
    "const defineConfig = x => x; defineConfig({ test: { retry: 1 } })",
    `${config}configure({ retry: 3, test: { retry: 0, hookTimeout: 10_000, env: { retry: 1 } } })`,
    {
      code: "export default { test: { retry: 1 } }",
      filename: "src/data.ts",
    },
    { code: 'it("x", fn, 2000)', options },
  ],
  invalid: [
    {
      code: `${config}configure({ test: { retry: process.env.CI ? 2 : 0 } })`,
      errors: [retry],
    },
    {
      code: 'import { it as spec } from "@effect/vitest"; spec.flakyTest(task)',
      errors: [retry],
    },
    {
      code: 'import { flakyTest as retry } from "@effect/vitest"; retry(task)',
      errors: [retry],
    },
    {
      code: 'import * as v from "@effect/vitest"; v.it.prop("x", data, fn, { retry: 3 })',
      errors: [retry],
    },
    {
      code: 'import { mergeConfig } from "vitest/config"; mergeConfig(base, { test: { retry: 2 } })',
      errors: [retry],
    },

    {
      code: `${vitest}it("x", { retry: 1, timeout: 10_001 }, fn)`,
      errors: [retry, timeout],
    },
    {
      code: 'import { it as spec } from "@effect/vitest"; spec.effect("x", fn, { retry: { count: 2 } })',
      errors: [retry],
    },
    {
      code: 'import * as v from "vitest"; v.test.skipIf(skip).each(rows)("x", fn, 30_000)',
      errors: [timeout],
    },
    {
      code: `${vitest}const check = test.extend({}); const timeout = 60 * 1000; const opts = { timeout } as const; check("x", opts, fn); check("y", opts, fn)`,
      errors: [timeout],
    },
    {
      code: 'describe("suite", { retry: 2 }, () => { beforeAll(fn, 30000); it("x", fn, 20000) })',
      errors: [retry, timeout, timeout],
    },
    {
      code: 'import { afterEach as cleanup } from "vitest"; cleanup(fn, 2001)',
      errors: [timeout],
      options,
    },
    {
      code: `${config}export default configure(() => ({ test: { retry: 2, testTimeout: 60_000, hookTimeout: 30000 } }))`,
      errors: [retry, timeout, timeout],
    },
    {
      code: 'import * as cfg from "vitest/config"; cfg.defineProject({ test: { retry: { count: 1 } } })',
      errors: [retry],
    },
    {
      code: 'import { defineConfig } from "vite"; defineConfig({ test: { projects: [{ test: { retry: 1 } }] } })',
      errors: [retry],
    },
    {
      code: "export default { test: { testTimeout: 2001 } }",
      filename: "vitest.config.mts",
      options,
      errors: [timeout],
    },
    {
      code: `${vitest}vi.setConfig({ testTimeout: 60_000 })`,
      errors: [timeout],
    },
  ],
})
