import { ruleTester } from "../../../../test/rule-tester.ts"
import { noReduceAccumulatorCopy } from "./no-reduce-accumulator-copy.ts"

const errors = [{ messageId: "accumulatorCopy" }]

ruleTester("ts").run("no-reduce-accumulator-copy", noReduceAccumulatorCopy, {
  valid: [
    {
      name: "pushing into the accumulator and returning it",
      code: "export const all = [[1], [2]].reduce((acc: Array<number>, xs) => { acc.push(...xs); return acc }, [])",
    },
    {
      name: "assigning onto the accumulator itself",
      code: "export const merged = [{ a: 1 }].reduce((acc, x) => Object.assign(acc, x), {})",
    },
    {
      name: "copying a value that is not the accumulator",
      code: "export const sums = [[1], [2]].reduce((acc: Array<number>, xs) => { acc.push(xs.slice(0).length); return acc }, [])",
    },
    {
      name: "a copy method on an accumulator not known to be an array",
      code: "declare const start: string\nexport const text = ['a'].reduce((acc, x) => acc.concat(x), start)",
    },
    {
      name: "a copy inside a nested function does not run per step",
      code: "export const fns = [1].reduce((acc: Array<() => Array<number>>, x) => { acc.push(() => [x].concat([])); return acc }, [])",
    },
    {
      name: "a local Object shadows the global",
      code: "const Object = { assign: (a: object, b: object) => b }\nexport const merged = [{ a: 1 }].reduce((acc, x) => Object.assign({}, acc, x), {})",
    },
    {
      name: "a local Array shadows the global",
      code: "const Array = { from: <T>(xs: Iterable<T>) => xs }\nexport const copy = [1].reduce((acc: Iterable<number>) => Array.from(acc), [1])",
    },
    {
      name: "a method named reduce with an extra argument",
      code: "declare const store: { reduce: (f: (acc: Array<number>) => Array<number>, init: Array<number>, label: string) => void }\nstore.reduce((acc) => acc.concat([1]), [], 'x')",
    },
    {
      name: "a function declaration inside the reducer is a boundary",
      code: "export const out = [1].reduce((acc: Array<number>, x) => { function copy(): Array<number> { return [x].concat([]) } acc.push(...copy()); return acc }, [])",
    },
    {
      name: "a local Array type shadows the global",
      code: "type Array<T> = { readonly concat: (x: T) => Array<T> }\ndeclare const start: Array<number>\nexport const all = [1].reduce((acc, x) => acc.concat(x), start)",
    },
  ],
  invalid: [
    {
      name: "a value named Array leaves the global Array type",
      code: "export const Array = 2\nconst start: Array<number> = []\nexport const all = [1].reduce((acc, x) => acc.concat([x + Array]), start)",
      errors,
    },
    {
      name: "an Array type declared in an unrelated function leaves the global",
      code: "export const other = () => { type Array<T> = { readonly value: T }; const box: Array<number> = { value: 1 }; return box }\nconst start: Array<number> = []\nexport const all = [1].reduce((acc, x) => acc.concat([x]), start)",
      errors,
    },
    {
      name: "Object.assign into a fresh object",
      code: "export const merged = [{ a: 1 }].reduce((acc, x) => Object.assign({}, acc, x), {})",
      errors,
    },
    {
      name: "Array.from the accumulator",
      code: "export const copy = [1, 2].reduce((acc: Array<number>, x) => { const next = Array.from(acc); next.push(x); return next }, [])",
      errors,
    },
    {
      name: "concat onto an array accumulator",
      code: "export const all = [[1], [2]].reduce((acc, xs) => acc.concat(xs), [] as Array<number>)",
      errors,
    },
    {
      name: "toSorted through a const alias of the accumulator",
      code: "export const sorted = [3, 1].reduce((acc: Array<number>, x) => { const current = acc; return [...current.toSorted(), x] }, [])",
      errors,
    },
    {
      name: "reduceRight with a function expression and a default accumulator",
      code: "export const all = [[1]].reduceRight(function (acc = [], xs: Array<number>) { return acc.slice().concat(xs) }, [] as Array<number>)",
      errors,
    },
    {
      name: "an initial value held in an annotated const",
      code: "const start: ReadonlyArray<number> = []\nexport const all = [1].reduce((acc, x) => acc.with(0, x), start)",
      errors,
    },
    {
      name: "an initial value produced by map on an array literal",
      code: "export const all = [1].reduce((acc, x) => acc.toReversed(), [1].map((n) => n * 2))",
      errors,
    },
    {
      name: "an optional chain and a computed method name",
      code: "export const all = [[1]].reduce((acc, xs) => acc?.['concat'](xs), [] as Array<number>)",
      errors,
    },
  ],
})
