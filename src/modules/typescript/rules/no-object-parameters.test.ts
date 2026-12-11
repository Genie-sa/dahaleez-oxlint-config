import { ruleTester } from "../../../../test/rule-tester.ts"
import { noObjectParameters } from "./no-object-parameters.ts"

const filename = "packages/core/src/x.ts"
const untyped = { dahaleez: { typeAware: false } }
const error = (parameter: string) => ({
  messageId: "objectParameter",
  data: { parameter },
})

ruleTester("ts").run("no-object-parameters", noObjectParameters, {
  valid: [
    "interface Owner { readonly id: string }\nexport const f = (value: Owner) => value.id",
    "export const f = <Value extends object>(value: Value) => value",
    "export const keys = <Value extends object>(value: Value) => Object.keys(value)",
    "const cache = new WeakMap<WeakKey, string>()\nexport const label = <Key extends WeakKey>(key: Key) => cache.get(key)",
    "export const f = (...rest: Array<object>) => rest",
    "export const isOwner = (value: unknown): value is { id: string } => typeof value === 'object' && value !== null && 'id' in value",
    "export const run = (items: Array<object>) => items.map((item) => String(item))",
    "type Alias = { readonly id: string }\nexport const f = (value: Alias) => value.id",
    {
      code: "interface Item { readonly id: string }\nexport const read = (item: Item) => item.id\nexport const inner = () => {\n  type Item = object\n  return 1\n}",
      settings: untyped,
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    {
      code: "export const isOwner = (value: object): value is { id: string } => 'id' in value",
      errors: [error("value")],
    },
    {
      code: "export const keys = (item: object): Array<string> => Object.keys(item)",
      errors: [error("item")],
    },
    {
      code: "const cache = new WeakMap<object, string>()\nexport const label = (key: object) => cache.get(key)",
      errors: [error("key")],
    },
    {
      code: "export const watch = (target: object) => new WeakRef(target)",
      errors: [error("target")],
    },
    {
      code: "export const describe = (value: object) => { if (value instanceof Date) return value.toISOString(); return 'other' }",
      errors: [error("value")],
    },
    {
      code: "export const run = (items: ReadonlyArray<string>) => items.map((item: object) => String(item))",
      errors: [error("item")],
    },
    {
      code: "export function load(id: string): string\nexport function load(id: object): string { return String(id) }",
      errors: [error("id")],
    },
    {
      code: "export class Store { constructor(private readonly seed: object) {} }",
      errors: [error("seed")],
    },
    {
      code: "export function f(value: object) { return use(value) }",
      errors: [error("value")],
    },
    {
      code: "export const f = (value: object = {}) => use(value)",
      errors: [error("value")],
    },
    {
      code: "export const f = ({ value }: object) => use(value)",
      errors: [error("{ value }")],
    },
    {
      code: "export const f = (value: string | object) => use(value)",
      errors: [error("value")],
    },
    {
      code: "export type Consumer = (value: object) => void",
      errors: [error("value")],
    },
    {
      name: "typed: an alias of object",
      code: "type Bag = object\nexport const f = (bag: Bag) => use(bag)",
      errors: [error("bag")],
    },
    {
      name: "typed: a generic alias instantiated with object",
      code: "type Identity<T> = T\nexport const f = (bag: Identity<object>) => use(bag)",
      errors: [error("bag")],
    },
    {
      name: "without types a local alias resolves",
      code: "type Bag = (object)\nexport const f = (bag: Bag) => use(bag)",
      settings: untyped,
      errors: [error("bag")],
    },
    {
      name: "without types a generic alias resolves its argument",
      code: "type Identity<T> = T\nexport const f = (bag: Identity<object>) => use(bag)",
      settings: untyped,
      errors: [error("bag")],
    },
  ].map((test) => ({ ...test, filename })),
})
