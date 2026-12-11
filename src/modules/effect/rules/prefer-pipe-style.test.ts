import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferPipeStyle } from "./prefer-pipe-style.ts"

const imports =
  'import { Array as Arr, Effect, Option, Stream, pipe } from "effect"\n'
const direct = (code: string, name: string) => ({
  code: `${imports}${code}`,
  errors: [{ messageId: "direct", data: { name } }],
})

ruleTester().run("prefer-pipe-style", preferPipeStyle, {
  valid: [
    `${imports}item.pipe(Option.map(f)).pipe(Option.getOrNull)`,
    `${imports}pipe(pipe(item, Option.map(f)), Option.getOrNull)`,
    `${imports}Option.map(item, f)`,
    `${imports}pipe(items, Arr.map(f), Arr.getSomes)`,
    `${imports}items.pipe(Effect.map(f), Effect.map(g))`,
    `${imports}pipe(Option.some(1), custom)`,
    `${imports}Option.map(Option.some(1), f)`,
    `${imports}Effect.gen(function* () {\n yield* task\n}).pipe(Effect.map(f))`,
    `${imports}pipe(item, Option.map(...args))`,
    `${imports}pipe(...items, Option.getOrNull)`,
    `${imports}const run = (Option) => pipe(item, Option.map(f))`,
    `${imports}const run = (pipe) => pipe(item, Option.map(f))`,
    `${imports}const run = (Arr) => Arr.map(Arr.filter(items, ok), f)`,
    `${imports}items.pipe(custom)`,
    `${imports}pipe(item, Effect.withSpan("setup"))`,
  ],
  invalid: [
    {
      code: `${imports}pipe(Option.map(item, f), Option.getOrNull)`,
      errors: [{ messageId: "pipe" }],
    },
    {
      code: `${imports}Option.getOrNull(Option.map(Option.filter(item, ok), f))`,
      errors: [{ messageId: "pipe" }],
    },
    direct("pipe(item, Option.match(handlers))", "Option.match"),
    direct("stream.pipe(Stream.runHead)", "Stream.runHead"),
    direct("pipe(items, Arr.map(f))", "Array.map"),
    direct(
      'import * as E from "effect"\nE.pipe(item, E.Option.getOrNull)',
      "Option.getOrNull"
    ),
    direct(
      'import { pipe as apply } from "effect/Function"\napply(value, Effect.map(f))',
      "Effect.map"
    ),
    {
      code: `${imports}Arr.map(Arr.filter(items, ok), f)`,
      errors: [{ messageId: "pipe" }],
    },
    {
      code: `${imports}Arr.getSomes(Arr.map(items, f))`,
      errors: [{ messageId: "pipe" }],
    },
  ],
})
