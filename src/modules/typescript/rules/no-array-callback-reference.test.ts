import { ruleTester } from "../../../../test/rule-tester.ts"
import { noArrayCallbackReference } from "./no-array-callback-reference.ts"

const filename = "packages/core/src/x.ts"
const untyped = { dahaleez: { typeAware: false } }
const errors = [{ messageId: "noArrayCallbackReference" }]

ruleTester("ts").run("no-array-callback-reference", noArrayCallbackReference, {
  valid: [
    {
      code: `import * as Option from "effect/Option"
       declare const isRunning: (value: string) => boolean
       export const running = Option.filter(Option.some("a"), isRunning)`,
    },
    {
      code: `import * as E from "effect"
       declare const load: (id: string) => E.Effect.Effect<string>
       export const all = (ids: Array<string>) => E.Effect.forEach(ids, load)`,
    },
    {
      code: `export const numbers = ["1", "2"].map((text) => Number(text))
       export const present = [0, 1].filter(Boolean)`,
    },
    {
      name: "a non-array receiver takes its own callback contract",
      code: `declare const parseInt: (text: string) => number
       declare const store: { map(f: (text: string) => number): void }
       store.map(parseInt)`,
    },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    { code: 'export const numbers = ["1", "2"].map(parseInt)' },
    {
      code: `declare const guards: { isValid(row: string): boolean }
       export const kept = (rows: Array<string>) => rows.filter(guards.isValid)`,
    },
    {
      code: `import * as Arr from "effect/Array"
       export const numbers = Arr.map(["1", "2"], parseInt)`,
    },
    {
      code: `import { Array as Arr } from "effect"
       export const numbers = Arr.map(["1", "2"], parseInt)`,
    },
    {
      name: "a local named Effect is not the module",
      code: 'const Effect = ["a", "b"]\nexport const all = Effect.forEach(console.log)',
    },
    {
      name: "without types any receiver reports",
      code: `declare const store: { map(f: (text: string) => number): void }
       store.map(parseInt)`,
      settings: untyped,
    },
  ].map((test) => ({ ...test, filename, errors })),
})
