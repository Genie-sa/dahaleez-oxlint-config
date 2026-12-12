import { ruleTester } from "../../../../test/rule-tester.ts"
import { noUnsignaledPoll } from "./no-unsignaled-poll.ts"

const vitest = 'import { vi, it, expect } from "vitest"\n'
const testBody = (body: string) =>
  `${vitest}it("works", async () => { ${body} })`
const recorder = [{ messageId: "recorder" }]
const waitFor = [{ messageId: "waitFor" }]
const waitUntil = [{ messageId: "waitUntil" }]
const repeatedYield = [{ messageId: "repeatedYield" }]
const missingMatcher = [{ messageId: "missingMatcher" }]

ruleTester().run("no-unsignaled-poll", noUnsignaledPoll, {
  valid: [
    {
      code: testBody("await expect.poll(() => requests.length).toBe(1)"),
      options: [{ recorderNames: ["outbox"] }],
    },
    testBody("await expect.poll(() => state.current.requests.length).toBe(1)"),
    testBody("await expect.poll(() => products).toHaveLength(2)"),
    testBody("await vi.waitFor(() => expect(screen.text).toBe('done'))"),
    testBody(
      "const expect = other; await vi.waitFor(() => expect(spy).toHaveBeenCalled())"
    ),
    testBody("await send(); expect(spy).toHaveBeenCalled()"),

    testBody("await vi.waitFor(() => expect(state.ready).toBe(true))"),
    testBody("await vi.waitFor(() => void expect(state.ready).toBe(true))"),
    testBody(
      "await vi.waitFor(() => { if (!state.ready) throw Error('not ready') })"
    ),
    testBody("await vi.waitFor(() => screen.getByText('ready'))"),
    testBody("await vi.waitFor(async () => { await assertReady() })"),
    testBody("await vi.waitFor(() => expect(ready).to.be.true)"),
    testBody("await vi.waitUntil(() => state.ready === true)"),
    testBody("await vi.waitUntil(() => { if (ready) return true })"),
    'import { it } from "@effect/vitest"; import { Effect, Deferred, Fiber } from "effect"; it.effect("x", () => Effect.gen(function* () { yield* Deferred.await(signal); yield* Fiber.join(worker) }))',
    testBody("await vi.waitUntil(() => { if (ready) return result })"),
    testBody("await expect.poll(() => state.value).not.toBe('idle')"),
    testBody(
      "let ready = false; start(() => { ready = true }); await expect.poll(() => ready).toBe(true)"
    ),
    testBody("const expect = other; await expect.poll(() => true).toBe(true)"),
    testBody("return expect.poll(read).toEqual(42)"),
    testBody(
      "await Promise.resolve(); expect(started).toBe(true); await Promise.resolve()"
    ),
    testBody("await Promise.resolve(first); await Promise.resolve(second)"),
    testBody("await once(server, 'ready'); await once(server, 'done')"),
    testBody(
      "await vi.advanceTimersByTimeAsync(1); await vi.advanceTimersByTimeAsync(1)"
    ),
    testBody("while (!state.ready) await Promise.resolve()"),
    testBody(
      "while (!ready && Date.now() < deadline) await new Promise(setImmediate)"
    ),
    testBody(
      "const Date = api; while (Date.now() < target) await Promise.resolve()"
    ),
    testBody(
      "for (let i = 0; i < 10; i++) { if (ready()) break; await Promise.resolve() }"
    ),
    {
      name: "fixed-duration waits belong to no-fixed-wait-in-tests",
      code: testBody(
        "await sleep(20); await sleep(20); for (;;) await new Promise(r => setTimeout(r, 10))"
      ),
    },
    'import { vi as clock } from "@effect/vitest"; await clock.waitUntil(() => read())',
    'import * as v from "vitest"; await v.expect.poll(read).toBe(true)',
    `${vitest}async function run(vi, expect) { await vi.waitFor(() => false); await expect.poll(read) }`,
    "const vi = createApi(); vi.waitUntil(() => false)",
    'import { vi } from "other"; vi.waitFor(() => false)',
    'const it = otherRunner; it("x", async () => { await Promise.resolve(); await Promise.resolve() })',
    testBody(
      "const Promise = scheduler; await Promise.resolve(); await Promise.resolve()"
    ),
    "export const tick = async () => { await Promise.resolve(); await Promise.resolve() }",
  ],
  invalid: [
    {
      code: testBody(
        "await expect.poll(() => send).toHaveBeenNthCalledWith(1, data)"
      ),
      errors: recorder,
    },
    {
      code: testBody("await vi.waitFor(() => expect(outbox).toHaveLength(1))"),
      options: [{ recorderNames: ["outbox"] }],
      errors: recorder,
    },
    {
      code: testBody(
        "await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1))"
      ),
      errors: recorder,
    },
    {
      code: testBody(
        "await vi.waitFor(() => { expect(api.send).not.toHaveBeenCalled() })"
      ),
      errors: recorder,
    },
    {
      code: testBody("await expect.poll(() => send.mock.calls.length).toBe(1)"),
      errors: recorder,
    },
    {
      code: testBody(
        "await expect.poll(() => spy).not.toHaveBeenCalledWith(42)"
      ),
      errors: recorder,
    },
    {
      code: testBody(
        "await vi.waitFor(() => expect(requests).toHaveLength(1))"
      ),
      errors: recorder,
    },
    {
      code: testBody(
        "await expect.poll(() => logs.recordedCalls.size).toBe(1)"
      ),
      errors: recorder,
    },
    {
      code: 'import { expect as check } from "vitest"; await check.poll(() => client.mock.results[0]).toBeDefined()',
      errors: recorder,
    },

    { code: testBody("await vi.waitFor(() => state.ready)"), errors: waitFor },
    { code: testBody("await vi.waitFor(() => {})"), errors: waitFor },
    {
      code: 'import { vi as clock } from "@effect/vitest"; await clock.waitFor(() => { return count() > 0 })',
      errors: waitFor,
    },
    {
      code: 'import * as v from "vitest"; const wait = v.vi.waitFor; const check = () => false; await wait(check)',
      errors: waitFor,
    },
    { code: "await vitest.waitFor(() => Promise.resolve())", errors: waitFor },
    { code: "await vi.waitUntil(() => false)", errors: waitUntil },
    { code: "await vi.waitUntil(() => { return true })", errors: waitUntil },
    {
      code: 'import { it as spec } from "@effect/vitest"; import { Effect as Fx } from "effect"; spec.effect("x", () => Fx.gen(function* () { yield* Fx.yieldNow; yield* Fx.yieldNow }))',
      errors: repeatedYield,
    },
    {
      code: testBody("await vi.waitUntil(() => { ready() })"),
      errors: waitUntil,
    },
    {
      code: testBody(
        "await vi.waitUntil(() => { rows.map(() => { return ready }) })"
      ),
      errors: waitUntil,
    },
    { code: testBody("await expect.poll(read)"), errors: missingMatcher },
    {
      code: testBody("await expect.poll(() => true).toBe(true)"),
      errors: [{ messageId: "constantPoll" }],
    },
    {
      code: 'import { expect as check } from "vitest"; const initial = 0; await check.poll(() => initial).not.toBe(0)',
      errors: [{ messageId: "constantPoll" }],
    },
    {
      code: 'import { expect as check } from "vitest"; const run = () => check.poll(read)',
      errors: missingMatcher,
    },
    {
      code: testBody(
        "await Promise.resolve(); await Promise.resolve(); await Promise.resolve()"
      ),
      errors: repeatedYield,
    },
    {
      code: 'it("x", async () => { for (let i = 0; i < 5; i++) { await Promise.resolve() } })',
      errors: repeatedYield,
    },
    {
      code: testBody(
        "for (let index = 0; index < 5; index += 1) await Promise.resolve()"
      ),
      errors: repeatedYield,
    },
    {
      code: testBody("while (true) await new Promise(setImmediate)"),
      errors: repeatedYield,
    },
    {
      code: testBody(
        "while (Date.now() < deadline) await new Promise(setImmediate)"
      ),
      errors: repeatedYield,
    },
    {
      code: testBody(
        "while (performance.now() - start < 250) await Promise.resolve()"
      ),
      errors: repeatedYield,
    },
    {
      code: testBody("do { await 0 } while (ticks-- > 0)"),
      errors: repeatedYield,
    },
    {
      code: testBody(
        "await new Promise(resolve => queueMicrotask(resolve)); await new Promise(resolve => process.nextTick(resolve))"
      ),
      errors: repeatedYield,
    },
    {
      code: 'import { setImmediate as tick } from "node:timers/promises"; import { it as spec } from "@effect/vitest"; spec("x", async () => { await tick(); await tick() })',
      errors: repeatedYield,
    },
  ],
})
