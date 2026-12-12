import { ruleTester } from "../../../../test/rule-tester.ts"
import { noFlakeMaskingTimeout } from "./no-flake-masking-timeout.ts"

const errors = [{ messageId: "override" }]
const options = [{ coveredAboveMs: 10_000 }]

ruleTester().run("no-flake-masking-timeout", noFlakeMaskingTimeout, {
  valid: [
    'it("x", options, makeCallback())',
    'it("x", options, helpers.run)',
    "beforeAll(fn, undefined)",
    'it("x", fn); beforeAll(fn)',
    'it("x", { retry: 2 }, fn)',
    'test.each([{ timeout: 5 }])("row", fn)',
    'import { it } from "@effect/vitest"; it.prop("x", { timeout: 100 }, fn)',
    'import { test } from "node:test"; test("x", { timeout: 50 }, fn)',
    'import { it } from "vitest"; function local(it) { it("x", fn, 100) }',
    'it("x", opts, () => run())',
    'it("x", opts, fn)',
    'const test = custom; test("x", fn, 22)',
    { code: 'it("x", fn, 10_001)', options },
    { code: "vi.setConfig({ testTimeout: 15 * 1000 })", options },
  ],
  invalid: [
    { code: 'it("x", { timeout: 5000 }, fn)', errors },
    { code: 'it("x", fn, 0)', errors },
    { code: 'it("x", fn, 10_000)', errors, options },
    { code: 'it("x", fn, 20_000)', errors },
    { code: 'test("x", () => run(), fromEnv)', errors, options },
    { code: 'test("x", { timeout: budget() }, fn)', errors, options },
    {
      code: 'import * as v from "vitest"; v.test.each(data)("x", fn, 100)',
      errors,
    },
    {
      code: 'import { it as spec } from "@effect/vitest"; spec.effect("x", fn, {timeout: 400})',
      errors,
    },
    {
      code: 'import { it } from "@effect/vitest"; it.prop("x", data, fn, 2500)',
      errors,
    },
    {
      code: 'import { beforeAll as setup } from "vitest"; setup(fn, 500)',
      errors,
    },
    {
      code: "export default { test: { hookTimeout: 8000, testTimeout: 6000 } }",
      filename: "vitest.config.ts",
      errors: [...errors, ...errors],
    },
    {
      code: 'import { mergeConfig } from "vitest/config"; mergeConfig(base, { test: { projects: [{test: { testTimeout: 20 }}] } })',
      errors,
    },
    {
      code: 'const opts = {timeout: 100}; test("a",opts, fn); test("b",opts, fn)',
      errors,
    },
  ],
})
