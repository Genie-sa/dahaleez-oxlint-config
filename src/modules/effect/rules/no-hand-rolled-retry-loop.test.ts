import { ruleTester } from "../../../../test/rule-tester.ts"
import { noHandRolledRetryLoop } from "./no-hand-rolled-retry-loop.ts"

const filename = "packages/core/src/x.ts"

const retryLoop = [{ messageId: "retryLoop" }]
const pollingLoop = [{ messageId: "pollingLoop" }]

ruleTester("ts").run("no-hand-rolled-retry-loop", noHandRolledRetryLoop, {
  valid: [
    `import { Effect, Schedule } from "effect"
     export const fetchPr = load.pipe(Effect.retry(Schedule.exponential("200 millis").pipe(Schedule.upTo({ times: 4 }))))`,
    `export async function drain(queue: { take(): Promise<number | undefined> }) {
       while (true) { const job = await queue.take(); if (job === undefined) return }
     }`,
    "for (let attempt = 0; attempt < 3; attempt++) { console.log(attempt) }",
    `export async function drainSlowly(queue: string[]) {
       while (queue.length > 0) { send(queue.shift()); await sleep(100) }
     }`,
    `export async function schedule(jobs: Job[]) {
       while (true) { const job = await next(); jobs.push(() => sleep(job.delay)) }
     }`,
    `export async function pace(items: string[]) {
       for (let i = 0; i < items.length; i++) { try { await send(items[i]) } catch (error) { throw new SendError({ cause: error }) } await sleep(10) }
     }`,
    `export async function send(items: string[]) {
       for (let i = 0; i < items.length; i++) { try { await post(items[i]) } catch { return } await sleep(10) }
     }`,
    `export async function stream(items: string[]) {
       for (const item of items) { try { await post(item) } catch { await sleep(10) } }
     }`,
    `export async function reap(child: { wait(): Promise<void> }) {
       for (let attempt = 0; attempt < 3; attempt++) { await child.wait() }
     }`,
    `export async function resume(stream: { pause(): void }) {
       for (let retries = 0; retries < 3; retries++) { stream.pause() }
     }`,
    `const setTimeout = (f: () => void, ms: number) => [f, ms]
     export function tick() { while (true) { setTimeout(() => undefined, 10) } }`,
  ].map((code) => ({ code, filename })),
  invalid: [
    {
      code: `export async function put(body: string) {
               for (let attempt = 1; attempt <= 4; attempt++) {
                 try { return await r2.put(body) } catch { await sleep(attempt * 250) }
               }
             }`,
      errors: retryLoop,
    },
    {
      code: `export async function waitReady() {
               while (true) { if (await isReady()) return; await new Promise((r) => setTimeout(r, 1000)) }
             }`,
      errors: retryLoop,
    },
    {
      code: `import { Effect } from "effect"
             export const poll = Effect.fn("poll")(function* () {
               while (true) { const s = yield* status(); if (s === "done") return s; yield* Effect.sleep("1 second") }
             })`,
      errors: pollingLoop,
    },
    {
      code: `export async function claim() {
               for (;;) { const job = await tryClaim(); if (job) return job; await delay(500) }
             }`,
      errors: retryLoop,
    },
    {
      code: `export async function create() {
               let tries = 0
               do { tries++; await backoff(tries) } while (tries < 5 && !(await created()))
             }`,
      errors: retryLoop,
    },
    {
      code: `export async function upload(state: { retries: number }) {
               while (state.retries < 3) { await sleepWithJitter(100); state.retries++ }
             }`,
      errors: retryLoop,
    },
    {
      code: `export async function connect(url: string) {
               let connected = false
               while (!connected) { try { await open(url); connected = true } catch (error) { log(error); await pause(1000) } }
             }`,
      errors: retryLoop,
    },
    {
      code: `import { setTimeout } from "node:timers/promises"
             export async function waitFor() { while (true) { if (await ready()) return; await setTimeout(100) } }`,
      errors: retryLoop,
    },
    {
      code: `import * as timers from "timers/promises"
             export async function waitFor() { while (true) { if (await ready()) return; await timers.setTimeout(100) } }`,
      errors: retryLoop,
    },
    {
      code: `import { Effect as Fx } from "effect"
             export const poll = Fx.gen(function* () { while (true) { yield* Fx.sleep("1 second") } })`,
      errors: pollingLoop,
    },
    {
      code: `import { sleep as nap } from "effect/Effect"
             import * as E from "effect"
             export const poll = E.Effect.fnUntraced(function* () { while (true) { yield* nap("1 second") } })`,
      errors: pollingLoop,
    },
    {
      code: `const Effect = { gen: (body: () => Generator) => body }
             export const poll = Effect.gen(function* () { while (true) { yield* sleep(1000) } })`,
      errors: retryLoop,
    },
    {
      code: `import { sleep } from "./time"
             export async function nested(items: string[]) {
               for (let attempt = 0; attempt < 3; attempt++) {
                 while (true) { if (await ready()) break; await sleep(100) }
               }
             }`,
      errors: retryLoop,
    },
  ].map((test) => ({ ...test, filename })),
})
