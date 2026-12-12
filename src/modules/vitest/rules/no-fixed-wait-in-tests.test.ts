import { ruleTester } from "../../../../test/rule-tester.ts"
import { noFixedWaitInTests } from "./no-fixed-wait-in-tests.ts"

const filename = "src/x.test.ts"
const vitest = 'import { expect, it, vi } from "vitest"\n'
const timers = 'import { setTimeout as pause } from "node:timers/promises"\n'
const wait = (kind: string) => ({
  messageId: "fixedWait",
  data: { wait: kind },
})

ruleTester("ts").run("no-fixed-wait-in-tests", noFixedWaitInTests, {
  valid: [
    {
      code: `${vitest}it("x", async () => { const scheduler = queue; await scheduler.wait(event) })`,
    },
    {
      code: `${vitest}it("x", async () => { vi.useFakeTimers(); const done = new Promise(r => setTimeout(r, 5)); vi.advanceTimersByTime(5); await done })`,
    },
    {
      code: `${vitest}it("x", () => new Promise(r => setTimeout(r => r(), 5)))`,
    },
    {
      code: 'import { it } from "@effect/vitest"; const Effect = other; it.live("x", () => Effect.sleep(200))',
    },

    {
      name: "fake timers",
      code: `${vitest}it("ticks", async () => { vi.useFakeTimers(); await vi.advanceTimersByTimeAsync(100); expect(1).toBe(1) })`,
    },
    {
      name: "polling a condition",
      code: `${vitest}it("settles", async () => { await vi.waitFor(() => expect(done()).toBe(true)) })`,
    },
    {
      name: "a production file waits as it likes",
      code: "export const backoff = async (sleep: (ms: number) => Promise<void>) => { await sleep(100) }",
    },
    {
      name: "a production retry with setTimeout",
      code: "export const later = () => new Promise((resolve) => setTimeout(resolve, 10))",
    },
    {
      name: "Effect time belongs to the effect rules",
      code: `import { it } from "@effect/vitest"\nimport { Effect } from "effect"\nit.effect("x", () => Effect.gen(function* () { yield* Effect.sleep("1 second") }))`,
    },
    {
      name: "a sleep without a duration is an event wait",
      code: `${vitest}declare const wait: (event: string) => Promise<void>\nit("x", async () => { await wait("ready") })`,
    },
    {
      name: "a local Promise is not the global",
      code: `${vitest}class Promise<T> { constructor(_: (resolve: (value: T) => void) => void) {} }\nit("x", () => { new Promise((resolve) => setTimeout(resolve, 0)) })`,
    },
    {
      name: "a timer that does other work than settling",
      code: `${vitest}it("x", async () => { await new Promise((resolve) => emitter.once("ready", resolve)) })`,
    },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    {
      code: `${vitest}it("x", async () => { await scheduler.wait(ms) })`,
      errors: [wait("a sleep helper")],
    },
    {
      code: `${vitest}import { scheduler as clock } from "node:timers/promises"; it("x", async () => { await clock.wait(ms) })`,
      errors: [wait("a sleep helper")],
    },
    {
      code: 'import { it as check } from "@effect/vitest"; import { Effect as Fx } from "effect"; check.live("x", () => Fx.gen(function* () { yield* Fx.sleep("1 second") }))',
      errors: [{ messageId: "liveSleep" }],
    },
    {
      code: `${vitest}it("x", () => new Promise(done => window.setTimeout(() => done(), 5)))`,
      errors: [wait("a Promise settled by setTimeout")],
    },
    {
      code: `${vitest}it("x", () => { vi.useFakeTimers(); vi.useRealTimers(); return new Promise(r => setTimeout(r, 5)) })`,
      errors: [wait("a Promise settled by setTimeout")],
    },
    {
      code: `${vitest}it("x", async () => { await Bun.sleep(ms) })`,
      errors: [wait("a sleep helper")],
    },

    {
      code: `${vitest}it("x", async () => { await new Promise((resolve) => setTimeout(resolve, 50)) })`,
      errors: [wait("a Promise settled by setTimeout")],
    },
    {
      code: `${vitest}const settle = () => new Promise((r) => globalThis.setTimeout(r, 0))\nit("x", async () => { await settle() })`,
      errors: [wait("a Promise settled by setTimeout")],
    },
    {
      code: `${vitest}${timers}it("x", async () => { await pause(10) })`,
      errors: [wait("setTimeout from timers/promises")],
    },
    {
      code: `${vitest}declare const sleep: (ms: number) => Promise<void>\nconst SETTLE_MS = 200\nit("x", async () => { await sleep(SETTLE_MS) })`,
      errors: [wait("a sleep helper")],
    },
    {
      code: `${vitest}declare const helpers: { delay(ms: number): Promise<void> }\nit("x", async () => { await helpers.delay(5) })`,
      errors: [wait("a sleep helper")],
    },
    {
      code: `${vitest}declare const page: { waitForTimeout(ms: number): Promise<void> }\nit("x", async () => { await page.waitForTimeout(300) })`,
      errors: [wait("waitForTimeout")],
    },
    {
      name: "vitest globals mode, nothing imported",
      code: 'declare const sleep: (ms: number) => Promise<void>\ndescribe("suite", () => { it("x", async () => { await sleep(10) }) })',
      errors: [wait("a sleep helper")],
    },
    {
      name: "global suite",
      code: 'suite("x", async () => { await new Promise(r => setTimeout(r, 50)) })',
      errors: [wait("a Promise settled by setTimeout")],
    },
    {
      name: "aliased vitest import",
      code: 'import { test as spec } from "@effect/vitest"\nspec("x", async () => { await new Promise((done) => setTimeout(done, 1)) })',
      errors: [wait("a Promise settled by setTimeout")],
    },
  ].map((test) => ({ ...test, filename })),
})
