import { ruleTester } from "../../../../test/rule-tester.ts"
import { noForkDetach } from "./no-fork-detach.ts"

const filename = "packages/core/src/x.ts"
const imports = 'import { Effect, Fiber, Layer, pipe } from "effect"\n'

const layerWith = (fork: string, tail = ""): string =>
  [
    imports,
    "const WorkerLive = Layer.effect(",
    "  Worker,",
    "  Effect.gen(function* () {",
    `    const fiber = yield* ${fork};`,
    tail,
    "    return { stop: Effect.void };",
    "  }),",
    ");",
    "",
  ].join("\n")

ruleTester("ts").run("no-fork-detach", noForkDetach, {
  valid: [
    layerWith("Effect.forkScoped(pollQueue)"),
    `${imports}const p = Effect.gen(function* () { const fiber = yield* Effect.forkChild(task); return fiber; });\n`,
    [
      imports,
      "const Live = Layer.effect(",
      "  Worker,",
      "  Effect.gen(function* () {",
      '    const run = Effect.fn("Worker.run")(function* (job: Job) { return yield* Effect.forkChild(execute(job)); });',
      "    return { run };",
      "  }),",
      ");",
      "",
    ].join("\n"),
    layerWith("Effect.forkChild(pollQueue)", "    yield* Fiber.join(fiber);"),
    layerWith(
      "pollQueue.pipe(Effect.forkChild)",
      "    yield* Fiber.await(fiber);"
    ),
    layerWith(
      "Effect.forkChild(pollQueue)",
      "    yield* fiber.pipe(Fiber.join);"
    ),
    layerWith(
      "Effect.forkChild(pollQueue)",
      "    yield* pipe(fiber, Fiber.join);"
    ),
    layerWith(
      "Effect.forkChild(pollQueue)",
      "    yield* Fiber.joinAll([fiber]);"
    ),
    `const Effect = { forkDetach: (self: unknown) => self }
     export const p = heartbeat.pipe(Effect.forkDetach)`,
    `import { forkDetach } from "effect/Effect"
export class C { forkDetach() {} }
export class D { forkDetach = 1 }
export interface X { forkDetach: boolean }
export interface Y { forkDetach(): void }
export type Z = Ns.forkDetach
`,
  ].map((code) => ({ code, filename })),
  invalid: [
    ...[
      `${imports}const p = Effect.gen(function* () { yield* Effect.forkDetach(heartbeat); });\n`,
      `${imports}const p = heartbeat.pipe(Effect.forkDetach);\n`,
      `import { Effect as Fx } from "effect"
       export const p = heartbeat.pipe(Fx.forkDetach)`,
      `import * as E from "effect"
       export const p = heartbeat.pipe(E.Effect.forkDetach)`,
      `import { forkDetach } from "effect/Effect"
       export const p = heartbeat.pipe(forkDetach)`,
      `import { forkDetach } from "effect/Effect"
       export const forks = { forkDetach }`,
    ].map((code) => ({ code, errors: [{ messageId: "detach" }] })),
    {
      code: layerWith("Effect.forkChild(pollQueue)"),
      errors: [
        {
          messageId: "layerChild",
          suggestions: [
            {
              messageId: "useForkScoped",
              output: layerWith("Effect.forkScoped(pollQueue)"),
            },
          ],
        },
      ],
    },
    {
      code: layerWith(
        "Effect.forkChild(pollQueue)",
        "    const other = yield* Effect.forkScoped(drain);\n    yield* Fiber.join(other);"
      ),
      errors: [
        {
          messageId: "layerChild",
          suggestions: [
            {
              messageId: "useForkScoped",
              output: layerWith(
                "Effect.forkScoped(pollQueue)",
                "    const other = yield* Effect.forkScoped(drain);\n    yield* Fiber.join(other);"
              ),
            },
          ],
        },
      ],
    },
    {
      code: `${imports}const Live = Layer.effectDiscard(Effect.gen(function* () { yield* Effect.forkChild(poll); }).pipe(Effect.withSpan('live')));\n`,
      errors: [
        {
          messageId: "layerChild",
          suggestions: [
            {
              messageId: "useForkScoped",
              output: `${imports}const Live = Layer.effectDiscard(Effect.gen(function* () { yield* Effect.forkScoped(poll); }).pipe(Effect.withSpan('live')));\n`,
            },
          ],
        },
      ],
    },
    {
      code: layerWith('Effect["forkChild"](pollQueue)'),
      errors: [{ messageId: "layerChild", suggestions: [] }],
    },
    {
      code: `import { Layer } from "effect"
import { forkChild, gen } from "effect/Effect"
export const Live = Layer.effectDiscard(gen(function* () { yield* forkChild(poll) }))
`,
      errors: [{ messageId: "layerChild", suggestions: [] }],
    },
  ].map((test) => ({ ...test, filename })),
})
