import { ruleTester } from "../../../../test/rule-tester.ts"
import { noModuleMocking } from "./no-module-mocking.ts"

const invalid = (code: string, api: string, method: string) => ({
  code,
  errors: [{ messageId: "moduleMock", data: { api, method } }],
})

ruleTester().run("no-module-mocking", noModuleMocking, {
  valid: [
    'import { vi as v } from "vitest"; v.fn(); v.mocked(fn); v.spyOn(user, "get")',
    'import { jest as j } from "@jest/globals"; j.requireActual("fs"); j.unmock("fs")',
    'import { mock } from "node:test"; mock.method(db, "query")',
    'import { mock } from "bun:test"; mock(() => 1)',
    'import { vi } from "vitest"; function f(vi) { vi.mock("db") }',
    'import { jest } from "./utils"; jest.mock("db")',
    'const vi = { mock() {} }; vi.mock("db")',
    'mock.module("db"); client.mock("db")',
    'import type { vi } from "vitest"; vi.mock("db")',
    'import { vi } from "vitest"; const call = vi.mock',
  ],
  invalid: [
    invalid(
      'import { vi } from "vitest"; vi.mock(import("./api"))',
      "vi",
      "mock"
    ),
    invalid(
      'import { vi as v } from "@effect/vitest"; v.doMock("./api")',
      "vi",
      "doMock"
    ),
    invalid(
      'import * as V from "vitest"; V.vi["importMock"]("fs")',
      "vi",
      "importMock"
    ),
    invalid(
      'import { vitest as v } from "vitest"; v.mock("./db")',
      "vitest",
      "mock"
    ),
    invalid('vi.mock("db")', "vi", "mock"),
    invalid('jest.doMock("db")', "jest", "doMock"),
    invalid('jest.setMock("db", {})', "jest", "setMock"),
    invalid(
      'import { jest as j } from "@jest/globals"; j.unstable_mockModule("db", () => ({}))',
      "jest",
      "unstable_mockModule"
    ),
    invalid(
      'import { mock as stub } from "bun:test"; stub.module("db", factory)',
      "mock",
      "module"
    ),
    invalid(
      'import * as test from "node:test"; test.mock.module("db")',
      "mock",
      "module"
    ),
    invalid(
      'import { vi } from "vitest"; const replace = vi.mock; replace("db")',
      "vi",
      "mock"
    ),
    invalid(
      'import { jest } from "@jest/globals"; const j = jest; j.mock("db")',
      "jest",
      "mock"
    ),
  ],
})
