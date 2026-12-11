import { ruleTester } from "../../../../test/rule-tester.ts"
import { noFocusedTests } from "./no-focused-tests.ts"

const filename = "src/user.test.ts"
const errors = [{ messageId: "focused" }]
const skipVitest = [{ skipVitest: true }]
const taggedOnly = "test.only.each`a | b\n${1} | ${2}`('case', () => {})"

ruleTester("ts").run("no-focused-tests", noFocusedTests, {
  valid: [
    "test('loads', () => {})",
    "describe.skip('user', () => {})",
    "it.each([1])('loads %d', () => {})",
    "test.concurrent('loads', () => {})",
    {
      name: "a local named test is not a test API",
      code: "const test = { only: (name: string) => name }\ntest.only('loads')",
    },
    {
      name: "a parameter named it shadows the global",
      code: "export const run = (it: { only: () => void }) => it.only()",
    },
    {
      name: "a local fit is not Jest's focused alias",
      code: "const fit = (size: number) => size\nfit(1)",
    },
    {
      name: "an import of something that is not a test API",
      code: "import { query } from './db'\nquery.only('users')",
    },
    {
      name: "an unrelated .only",
      code: "declare const options: { only: boolean }\nexport const focused = options.only",
    },
    {
      name: "a non-test import named context, read as data",
      code: "import { context } from './store.js'\nexport const filter = context.only",
    },
    {
      name: "a non-test import named context, even when called",
      code: "import { context } from './store.js'\ncontext.only('users')",
    },
    {
      name: "a test API's .only read without a call",
      code: "import { test } from 'vitest'\nexport const focus = test.only",
    },
    {
      name: "a const derived from a local, not a test API",
      code: "const runner = { only: (name: string) => name }\nconst check = runner\ncheck.only('loads')",
    },
    {
      name: "a const holding a local's .only",
      code: "const runner = { only: (name: string) => name }\nconst focus = runner.only\nfocus('loads')",
    },
    ...[
      "test.only('loads', () => {})",
      "describe.only('user', () => {})",
      "bench.only('sort', () => {})",
      "import { test } from 'vitest'\ntest.only('loads', () => {})",
      "import { it } from '@effect/vitest'\nit.only('loads', () => {})",
      "import { test } from 'vitest'\nconst check = test.extend({})\ncheck.only('loads', () => {})",
      "test.skipIf(false).only('loads', () => {})",
      taggedOnly,
      "fit('loads', () => {})",
      "fdescribe('user', () => {})",
    ].map((code) => ({
      name: `skipVitest leaves to vitest/no-focused-tests: ${code}`,
      code,
      options: skipVitest,
    })),
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    "test.only('loads', () => {})",
    "it.only('loads', () => {})",
    "describe.only('user', () => {})",
    "it.only.each([1])('loads %d', () => {})",
    "test.concurrent.only('loads', () => {})",
    "context.only('user', () => {})",
    "suite.only('user', () => {})",
    "bench.only('sort', () => {})",
    "test['only']('loads', () => {})",
    'test[ "only" ]("loads", () => {})',
    "test.skipIf(false).only('loads', () => {})",
    "test.runIf(true).only('loads', () => {})",
    "describe.each([1]).only('user %d', () => {})",
    "test?.only('loads', () => {})",
    "fit('loads', () => {})",
    "fdescribe('user', () => {})",
    "ftest('loads', () => {})",
    {
      name: "Vitest imported",
      code: "import { test } from 'vitest'\ntest.only('loads', () => {})",
    },
    {
      name: "Playwright's test.describe.only",
      code: "import { test } from '@playwright/test'\ntest.describe.only('user', () => {})",
    },
    {
      name: "an aliased import",
      code: "import { test as check } from 'node:test'\ncheck.only('loads', () => {})",
    },
    {
      name: "a namespace import",
      code: "import * as runner from 'node:test'\nrunner.test.only('loads', () => {})",
    },
    {
      name: "a default import",
      code: "import test from 'ava'\ntest.only('loads', () => {})",
    },
    {
      name: "a test API derived with test.extend",
      code: "import { test } from 'vitest'\nconst check = test.extend({})\ncheck.only('loads', () => {})",
    },
    {
      name: "a global test API derived through two consts",
      code: "const base = test.extend({})\nconst check = base\ncheck.only('loads', () => {})",
    },
    {
      name: "context from a test runner",
      code: "import { context } from 'mocha'\ncontext.only('user', () => {})",
    },
    {
      name: "a project's extended Playwright test",
      code: "import { test } from './fixtures'\ntest.only('loads', async () => {})",
    },
    { name: "a focused tagged-template table", code: taggedOnly },
    {
      name: "a const holding test.only",
      code: "const focus = test.only\nfocus('loads', () => {})",
    },
    "tape.only('loads', () => {})",
    "Given.only('a signed-in user', () => {})",
    "When.only('they log out', () => {})",
    "Then.only('the session ends', () => {})",
    "And.only('the cookie is cleared', () => {})",
    "Feature.only('sessions', () => {})",
    "Scenario.only('logout', () => {})",
    {
      name: "skipVitest still reports Playwright",
      code: "import { test } from '@playwright/test'\ntest.only('loads', () => {})",
      options: skipVitest,
    },
    {
      name: "skipVitest still reports a global Vitest does not define",
      code: "context.only('user', () => {})",
      options: skipVitest,
    },
    {
      name: "skipVitest still reports tape",
      code: "tape.only('loads', () => {})",
      options: skipVitest,
    },
    {
      name: "skipVitest still reports node:test",
      code: "import { it } from 'node:test'\nit.only('loads', () => {})",
      options: skipVitest,
    },
    {
      name: "skipVitest still reports a const holding Vitest's test.only, which the native rule misses",
      code: "import { test } from 'vitest'\nconst focus = test.only\nfocus('loads', () => {})",
      options: skipVitest,
    },
  ].map((test) =>
    typeof test === "string"
      ? { code: test, filename, errors }
      : { ...test, filename, errors }
  ),
})
