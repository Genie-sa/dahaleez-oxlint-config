import { ruleTester } from "../../../../test/rule-tester.ts"
import { boundedRetry } from "./bounded-retry.ts"

const filename = "packages/core/src/x.ts"
const imports = `import { Effect, Schedule } from "effect"\n`

ruleTester("ts").run("bounded-retry", boundedRetry, {
  valid: [
    `import { Effect } from "effect"
     export const a = call.pipe(Effect.retry({ times: 3 }))`,
    `import { Effect, Schedule } from "effect"
     export const b = call.pipe(Effect.retry(Schedule.exponential("100 millis").pipe(Schedule.jittered, Schedule.upTo({ times: 5 }))))`,
    `import { Effect, Schedule } from "effect"
     const policy = Schedule.max([Schedule.spaced("1 second"), Schedule.recurs(10)])
     export const c = Effect.retry(call, policy)`,
    `import { Effect } from "effect"
     import { transientPolicy } from "./policies"
     export const d = call.pipe(Effect.retry(transientPolicy))`,
    `${imports}const a = call.pipe(Effect.retry(Schedule.max([Schedule.exponential("100 millis"), Schedule.recurs(5)])));
const b = call.pipe(Effect.retry(Schedule.exponential("100 millis").pipe(Schedule.upTo("30 seconds"))));
const c = call.pipe(Effect.retry({ schedule: Schedule.spaced("1 second"), times: 3 }));
const d = call.pipe(Effect.retry({ times: 3 }));
`,
    `${imports}import { retryPolicy } from "./policies";
const a = call.pipe(Effect.retry(retryPolicy));
const b = call.pipe(Effect.retry(Schedule.max([Schedule.exponential("1 second"), retryPolicy])));
const c = poll.pipe(Effect.repeat(Schedule.spaced("1 second")));
const d = Other.retry(Schedule.spaced("1 second"));
`,
    `${imports}export const e = Effect.retry(call, ($) => $(Schedule.min([Schedule.recurs(3), Schedule.during("1 minute")])))`,
    `${imports}export const f = Effect.retry(call, Schedule.spaced(Duration.seconds(1)).pipe(Schedule.upTo({ times: 3 })))`,
    `${imports}const a = Effect.retry(call, Schedule.concat(Schedule.recurs(3), Schedule.recurs(5)));
const b = Effect.retry(call, Schedule.recurs(3).pipe(Schedule.concat(Schedule.spaced("1 second")), Schedule.upTo({ times: 10 })));
`,
    `${imports}export const h = Effect.retry(call, ($) => $(Schedule.spaced("1 second")).pipe(Schedule.upTo({ times: 3 })))`,
    `const Effect = { retry: (policy: unknown) => policy }
     const Schedule = { spaced: (d: string) => d }
     export const g = Effect.retry(Schedule.spaced("1 second"))`,
  ].map((code) => ({ code, filename })),
  invalid: [
    `import { Effect, Schedule } from "effect"
             export const a = call.pipe(Effect.retry(Schedule.exponential("100 millis")))`,
    `import { Effect, Schedule } from "effect"
             export const b = call.pipe(Effect.retry({ schedule: Schedule.spaced("1 second"), while: isTransient }))`,
    `import { Effect, Schedule } from "effect"
             export const c = Effect.retry(call, ($) => $(Schedule.min([Schedule.recurs(3), Schedule.spaced("1 second")])))`,
    `${imports}const p = call.pipe(Effect.retry(Schedule.exponential("100 millis")));\n`,
    `${imports}const p = Effect.retry(call, Schedule.spaced("1 second").pipe(Schedule.jittered));\n`,
    `${imports}const policy = Schedule.fixed("1 second");\nconst p = call.pipe(Effect.retry(policy));\n`,
    `${imports}const p = call.pipe(Effect.retry({ schedule: Schedule.exponential("1 second") }));\n`,
    `${imports}const e = call.pipe(Effect.retry({ schedule: Schedule.spaced("1 second"), while: isTransient }));\n`,
    `${imports}export const u = call.pipe(Effect.retry({ until: isPermanent }))`,
    `${imports}export const w = call.pipe(Effect.retry(Schedule.spaced("1 second").pipe(Schedule.while(({ attempt }) => attempt < 3))))`,
    `${imports}export const s = Effect.retry(call, Schedule.spaced(Duration.seconds(1)))`,
    `import { Effect as Fx, Schedule as S } from "effect"
     export const a = call.pipe(Fx.retry(S.forever))`,
    `import * as E from "effect"
     export const a = call.pipe(E.Effect.retry(E.Schedule.fibonacci("10 millis")))`,
    `${imports}export const m = Effect.retry(call, Schedule.max([Schedule.spaced("1 second"), Schedule.exponential("100 millis")]))`,
    `${imports}export const cron = Effect.retry(call, Schedule.cron("0 * * * *"))`,
    `${imports}export const c = Effect.retry(call, Schedule.concat(Schedule.recurs(3), Schedule.spaced("1 second")))`,
    `${imports}export const c = Effect.retry(call, Schedule.recurs(3).pipe(Schedule.concat(Schedule.spaced("1 second"))))`,
    `${imports}export const c = Effect.retry(call, Schedule.spaced("1 second").pipe(Schedule.upTo({ times: 3 }), Schedule.concat(Schedule.spaced("1 minute"))))`,
    `${imports}export const h = Effect.retry(call, ($) => $(Schedule.spaced("1 second")).pipe(Schedule.jittered))`,
    `import { retry } from "effect/Effect"
     import { spaced } from "effect/Schedule"
     export const member = call.pipe(retry(spaced("1 second")))`,
  ].map((code) => ({ code, filename, errors: [{ messageId: "unbounded" }] })),
})
