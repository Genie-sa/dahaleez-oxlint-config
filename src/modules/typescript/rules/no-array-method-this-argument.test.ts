import { ruleTester } from "../../../../test/rule-tester.ts"
import { noArrayMethodThisArgument } from "./no-array-method-this-argument.ts"

const filename = "packages/core/src/x.ts"
const untyped = { dahaleez: { typeAware: false } }
const errors = [{ messageId: "noArrayMethodThisArgument" }]

ruleTester("ts").run(
  "no-array-method-this-argument",
  noArrayMethodThisArgument,
  {
    valid: [
      {
        code: `import * as Arr from "effect/Array"
       import { Effect } from "effect"
       export const kept = Arr.filter([1, 2], (n) => n > 1)
       export const loaded = Effect.forEach([1, 2], (n) => Effect.succeed(n))`,
      },
      {
        code: `import { Array as Arr } from "effect"
       export const kept = Arr.filter([1, 2], (n) => n > 1)`,
      },
      { code: "export const doubled = [1, 2].map((n) => n * 2)" },
      {
        name: "a non-array receiver's second argument is its own",
        code: `declare const index: { find(key: string, fallback: number): number }
       export const found = index.find("a", 0)`,
      },
    ].map((test) => ({ ...test, filename })),
    invalid: [
      {
        code: "declare const scope: object\nexport const kept = (rows: Array<number>) => rows.filter(function () { return true }, scope)",
      },
      {
        name: "a local named Arr is not the module",
        code: "declare const scope: object\nconst Arr = [1, 2]\nexport const kept = Arr.filter(function () { return true }, scope)",
      },
      {
        name: "without types any receiver reports",
        code: `declare const index: { find(key: string, fallback: number): number }
       export const found = index.find("a", 0)`,
        settings: untyped,
      },
    ].map((test) => ({ ...test, filename, errors })),
  }
)
