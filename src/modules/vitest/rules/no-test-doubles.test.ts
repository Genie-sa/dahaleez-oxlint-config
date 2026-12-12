import { ruleTester } from "../../../../test/rule-tester.ts"
import { noTestDoubles } from "./no-test-doubles.ts"

const vitest = 'import { vi } from "vitest"\n'
const double = [{ messageId: "double" }]
const mutation = [{ messageId: "mutation" }]

ruleTester().run("no-test-doubles", noTestDoubles, {
  valid: [
    `${vitest}const observe = vi.fn<() => void>(); vi.fn(undefined)`,
    `${vitest}vi.spyOn(client, "send").mockClear(); vi.restoreAllMocks()`,
    `${vitest}vi.mock("./api"); vi.useFakeTimers(); vi.stubEnv("MODE", "test")`,
    `${vitest}function run(vi) { vi.fn(() => 1); vi.stubGlobal("fetch", fn) }`,
    'import { vi } from "somewhere"; vi.fn(fn)',
    'import { Layer } from "effect"; function run(Layer) { Layer.mock(Service) }',
    `${vitest}const window = target; window.fetch = fake`,
    `${vitest}function run(Object, Reflect) { Object.assign(window, { fetch }); Reflect.set(Date, "now", now) }`,
    `${vitest}const fetch = other; const client = { fetch }; client.fetch = fake`,
    `${vitest}document.title = "Hello"; Object.assign(globalThis, { app: state })`,
    "globalThis.fetch = polyfill; Widget.prototype.render = render; client.mockReturnValue(42)",
    "const vi = other; vi.mockObject(task)",
    `${vitest}const Layer = other; Layer.mock(store)`,
  ],
  invalid: [
    { code: `${vitest}const fake = vi.fn(() => 1)`, errors: double },
    {
      code: 'import { vi as api } from "vitest"; api.fn(implementation)',
      errors: double,
    },
    {
      code: 'import * as v from "vitest"; const replace = v.vi.stubGlobal; replace("fetch", fake)',
      errors: double,
    },
    {
      code: `${vitest}vi.spyOn(client, "send").mockImplementationOnce(fake)`,
      errors: double,
    },
    {
      code: `${vitest}const spy = vi.fn(); spy.mockReturnValue(42)`,
      errors: double,
    },
    {
      code: `${vitest}vi.mocked(send).mockResolvedValueOnce(response)`,
      errors: double,
    },
    { code: `${vitest}vi.mockObject(service)`, errors: double },
    { code: `${vitest}await vi.importMock("./api")`, errors: double },
    {
      code: 'import { Layer as L } from "effect"; L.mock(Store)',
      errors: double,
    },
    {
      code: 'import { mock as fake } from "effect/Layer"; fake(Service)',
      errors: double,
    },
    { code: 'it("x", () => { vi.fn((x) => x) })', errors: double },
    { code: `${vitest}window.fetch = fake`, errors: mutation },
    {
      code: `${vitest}const host = globalThis; host["WebSocket"] = fake`,
      errors: mutation,
    },
    { code: `${vitest}delete navigator.clipboard.writeText`, errors: mutation },
    {
      code: `${vitest}Object.defineProperty(Date, "now", { value: now })`,
      errors: mutation,
    },
    { code: `${vitest}Reflect.set(Math, "random", fake)`, errors: mutation },
    {
      code: `${vitest}Object.assign(Element.prototype, { click, focus })`,
      errors: mutation,
    },
    {
      code: `${vitest}Object.defineProperties(window, { fetch: descriptor })`,
      errors: mutation,
    },
    { code: "fetch = stub", filename: "src/setup.test.ts", errors: mutation },
    {
      code: "Widget.prototype.render = fake",
      filename: "tests/helpers.ts",
      errors: mutation,
    },
    {
      code: 'it("x", () => { Reflect.deleteProperty(globalThis, "fetch") })',
      errors: mutation,
    },
  ],
})
