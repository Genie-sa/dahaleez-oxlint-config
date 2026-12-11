import { ruleTester } from "../../../../test/rule-tester.ts"
import { explicitReturnTypes } from "./explicit-return-types.ts"

const filename = "packages/core/src/x.tsx"
const untyped = { dahaleez: { typeAware: false } }
const effect = 'import { Effect, Layer, Schema, Stream } from "effect"\n'
const error = (name: string) => ({
  messageId: "missingReturnType",
  data: { name },
})

ruleTester("tsx").run("explicit-return-types", explicitReturnTypes, {
  valid: [
    "export const add = (a: number, b: number): number => a + b",
    "export function add(a: number, b: number): number { return a + b }",
    "export default function add(a: number, b: number): number { return a + b }",
    "type Add = (a: number, b: number) => number\nexport const add: Add = (a, b) => a + b",
    "const add = (a: number, b: number) => a + b\nexport const sum = add(1, 2)",
    "export const handlers = { add: (a: number, b: number) => a + b }",
    "export const Badge = ({ on }: { on: boolean }) => (on ? <b /> : null)",
    "export function Page() { if (Math.PI > 4) { return null } return <main /> }",
    "export default () => <>empty</>",
    "export function load(id: string): string\nexport function load(id: number): number\nexport function load(id: string | number) { return id }",
    `${effect}export const program = (id: string) => Effect.succeed(id)`,
    `${effect}export const live = () => Layer.empty`,
    `${effect}export const numbers = () => Stream.make(1, 2)`,
    `${effect}export const user = () => Schema.Struct({ id: Schema.String })`,
    `${effect}export const piped = (id: string) => Effect.succeed(id).pipe(Effect.map((value) => value.length))`,
    `${effect}export function make() { return Effect.gen(function* () { return yield* Effect.succeed(1) }) }`,
    'import { Effect as Fx } from "effect"\nexport const program = () => Fx.succeed(1)',
    'import * as E from "effect"\nexport const program = () => E.Effect.succeed(1)',
    {
      name: "typed: an Effect returned through a local helper",
      code: `${effect}const load = (id: string) => Effect.succeed(id)\nexport const program = (id: string) => load(id)`,
    },
    {
      name: "without types an Effect call, a pipe on one and a curried factory are Effect code",
      code: `${effect}export const a = (id: string) => Effect.succeed(id).pipe(Effect.asVoid)\nexport const b = () => Effect.fn("b")(function* () { return 1 })()\nexport const c = () => Layer.empty`,
      settings: untyped,
    },
    {
      name: "typed: an Option is Effect code",
      code: 'import { Option } from "effect"\nexport const first = (items: Array<number>) => Option.fromNullishOr(items[0])',
    },
  ].map((code) =>
    typeof code === "string" ? { code, filename } : { ...code, filename }
  ),
  invalid: [
    {
      code: "export const add = (a: number, b: number) => a + b",
      errors: [error("add")],
    },
    {
      code: "export function add(a: number, b: number) { return a + b }",
      errors: [error("add")],
    },
    {
      code: "export default function (a: number) { return a }",
      errors: [error("default")],
    },
    { code: "export default (a: number) => a", errors: [error("default")] },
    {
      code: "export const add = function (a: number) { return a }",
      errors: [error("add")],
    },
    {
      code: "const add = (a: number) => a\nfunction sub(a: number) { return -a }\nexport { add, sub as minus }",
      errors: [error("add"), error("sub")],
    },
    {
      code: "export const run = async () => { await Promise.resolve() }",
      errors: [error("run")],
    },
    {
      name: "a function returning a plain value from an Effect module",
      code: `${effect}export const run = () => Effect.runSync(Effect.succeed(1))`,
      errors: [error("run")],
    },
    {
      name: "a local named Effect is not the module",
      code: "const Effect = { succeed: (n: number) => n }\nexport const program = () => Effect.succeed(1)",
      errors: [error("program")],
    },
    {
      name: "without types a local helper hides the Effect",
      code: `${effect}const load = (id: string) => Effect.succeed(id)\nexport const program = (id: string) => load(id)`,
      settings: untyped,
      errors: [error("program")],
    },
  ].map((test) => ({ ...test, filename })),
})
