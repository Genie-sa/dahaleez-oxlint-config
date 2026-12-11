import { ruleTester } from "../../../../test/rule-tester.ts"
import { noArrayFilterMap } from "./no-array-filter-map.ts"

const filterMap = [{ messageId: "arrayFilterMap" }]

ruleTester().run("no-array-filter-map", noArrayFilterMap, {
  valid: [
    "export const doubled = [1, 2].map((n) => n * 2)",
    "export const kept = [1, 2].flatMap((n) => (n > 1 ? [n * 2] : []))",
    {
      name: "iterator helpers are one lazy pass",
      code: "export const kept = [1, 2].values().filter((n) => n > 1).map((n) => n * 2).toArray()",
    },
    {
      name: "an unknown receiver",
      code: "declare const items: Iterable<number> & { filter: (f: (n: number) => boolean) => { map: (f: (n: number) => number) => number[] } }\nexport const kept = items.filter((n) => n > 1).map((n) => n * 2)",
    },
    {
      name: "a reassigned binding is not known",
      code: "let items: Array<number> = [1]\nitems = [2]\nexport const kept = items.filter((n) => n > 1).map((n) => n * 2)",
    },
    {
      name: "a call result without local evidence",
      code: "declare const read: () => Array<number>\nexport const kept = read().filter((n) => n > 1).map((n) => n * 2)",
    },
    {
      name: "a map then reduce",
      code: "export const total = [1, 2].map((n) => n * 2).reduce((a, b) => a + b, 0)",
    },
    {
      name: "a local Array type shadows the global",
      code: "type Array<T> = { readonly filter: (f: (n: T) => boolean) => Array<T>; readonly map: (f: (n: T) => T) => Array<T> }\nexport const kept = (items: Array<number>) => items.filter((n) => n > 1).map((n) => n * 2)",
    },
    {
      name: "a local ReadonlyArray interface shadows the global",
      code: "interface ReadonlyArray<T> { readonly filter: (f: (n: T) => boolean) => ReadonlyArray<T>; readonly map: (f: (n: T) => T) => ReadonlyArray<T> }\nexport const kept = (items: ReadonlyArray<number>) => items.filter((n) => n > 1).map((n) => n * 2)",
    },
    {
      name: "a type parameter named Array",
      code: "export const kept = <Array extends { readonly filter: (f: (n: number) => boolean) => { readonly map: (f: (n: number) => number) => number } }>(items: Array) => items.filter((n) => n > 1).map((n) => n * 2)",
    },
  ],
  invalid: [
    {
      name: "a value named Array leaves the global Array type",
      code: "export const Array = 2\nexport const run = (xs: Array<number>): Array<number> =>\n  xs.filter((n) => n > Array).map((n) => n + 1)",
    },
    {
      name: "an Array type declared in an unrelated function leaves the global",
      code: "export const other = () => { type Array<T> = { readonly value: T }; const box: Array<number> = { value: 1 }; return box }\nexport const kept = (items: Array<number>) => items.filter((n) => n > 1).map((n) => n * 2)",
    },
    "export const kept = [1, 2].filter((n) => n > 1).map((n) => n * 2)",
    "export const kept = [1, 2].map((n) => n * 2).filter((n) => n > 2)",
    {
      name: "a const initialized with an array",
      code: "const items = [1, 2]\nexport const kept = items.filter((n) => n > 1).map((n) => n * 2)",
    },
    {
      name: "a parameter annotated as ReadonlyArray",
      code: "export const kept = (items: ReadonlyArray<number>) => items.filter((n) => n > 1).map((n) => n * 2)",
    },
    {
      name: "a parameter annotated as readonly T[]",
      code: "export const kept = (items: readonly number[]) => items.filter((n) => n > 1).map((n) => n * 2)",
    },
    {
      name: "through an array-returning method",
      code: "export const kept = (items: Array<number>) => items.slice(1).filter((n) => n > 1).map((n) => n * 2)",
    },
    {
      name: "computed and optional calls",
      code: "export const kept = (items: Array<number>) => items['filter']((n) => n > 1)?.map((n) => n * 2)",
    },
  ].map((test) =>
    typeof test === "string"
      ? { code: test, errors: filterMap }
      : { ...test, errors: filterMap }
  ),
})
