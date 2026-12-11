import { ruleTester } from "../../../../test/rule-tester.ts"
import { noArrayForEach } from "./no-array-for-each.ts"

const filename = "packages/core/src/x.ts"
const untyped = { dahaleez: { typeAware: false } }
const errors = [{ messageId: "noArrayForEach" }]

ruleTester("ts").run("no-array-for-each", noArrayForEach, {
  valid: [
    {
      code: `import * as Effect from "effect/Effect"
       import * as Arr from "effect/Array"
       export const loaded = (ids: Array<string>) => Effect.forEach(ids, (id) => Effect.succeed(id))
       export const logged = (ids: Array<string>) => Arr.forEach(ids, (id) => console.log(id))`,
    },
    {
      code: `import { Effect as Fx } from "effect"
       export const loaded = (ids: Array<string>) => Fx.forEach(ids, (id) => Fx.succeed(id))`,
    },
    {
      name: "a Map is not an array",
      code: "export const log = (rows: Map<string, number>) => rows.forEach((row) => console.log(row))",
    },
    {
      name: "a custom forEach is not an array's",
      code: "declare const tree: { forEach(visit: (node: string) => void): void }\ntree.forEach((node) => console.log(node))",
    },
    {
      code: "export const log = (rows: Array<string>) => { for (const row of rows) console.log(row) }",
    },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    {
      code: "export const log = (rows: Array<string>) => rows.forEach((row) => console.log(row))",
    },
    {
      code: "export const log = (rows: ReadonlyArray<string>) => rows.forEach((row) => console.log(row))",
    },
    {
      code: "export const log = (rows?: Array<string>) => rows?.forEach((row) => console.log(row))",
    },
    {
      name: "a local named Effect is not the module",
      code: 'const Effect = ["a"]\nEffect.forEach((value) => console.log(value))',
    },
    {
      name: "without types any forEach reports",
      code: "export const log = (rows: Map<string, number>) => rows.forEach((row) => console.log(row))",
      settings: untyped,
    },
  ].map((test) => ({ ...test, filename, errors })),
})
