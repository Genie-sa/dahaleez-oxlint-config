import { ruleTester } from "../../../../test/rule-tester.ts"
import { noKnownValueWidening } from "./no-known-value-widening.ts"

const filename = "packages/core/src/x.ts"
const untyped = { dahaleez: { typeAware: false } }
const error = (subject: string, target: string) => ({
  messageId: "widening",
  data: { subject, target },
})
const binding = (name: string, target: string) =>
  error(`binding \`${name}\``, target)

ruleTester("ts").run("no-known-value-widening", noKnownValueWidening, {
  valid: [
    "export const value = { id: 1 }",
    "export const body: unknown = JSON.parse('{}')",
    "declare const read: () => unknown\nexport const value: unknown = read()",
    "declare const read: () => Record<string, unknown>\nexport const fields: Record<string, unknown> = read()",
    "export const fields: Record<string, unknown> = {}",
    "export const scores: Record<string, number> = {}",
    "type Command = () => void\nexport const commands = { start: () => {} } satisfies Record<string, Command>",
    "interface User { readonly id: string }\nexport const user: User = { id: 'a' }",
    "type User = { readonly id: string }\nexport const user: User = { id: 'a' }",
    "export const label: string = 'a'",
    "export const make = <T>(value: T) => { const held: unknown = value; return held }",
    "export class Registry { entries: Record<string, unknown> = {} }",
    "export const config = { port: 1 } as const",
    "interface User { readonly id: string }\nexport const load = (): User => ({ id: 'a' })",
    "export const make = (): Array<number> => [1]",
    "declare const raw: unknown\nexport const narrowed = raw as { id: string }",
    "export const twice = (value: string) => value as unknown as string",
    "export const isUser = (value: unknown): value is { id: string } => typeof value === 'object'\ndeclare const raw: unknown\nexport const ok = isUser(raw)",
    "export const isUser = (value: unknown): value is { id: string } => typeof value === 'object'\nexport const check = (input: unknown) => isUser(input)",
    {
      name: "without types a call result is not known",
      code: "export const value: unknown = load()",
      settings: untyped,
    },
    {
      name: "a const assertion keeps inference, even on an empty object",
      code: "export const BASELINE_OFF = {} as const",
    },
    {
      name: "a const assertion in angle-bracket form",
      code: "export const empty = <const>{}",
    },
    {
      name: "typed: a return whose value already has the declared type",
      code: "export type Choice = object | string\ndeclare const read: () => Choice\nexport const next = (): Choice => read()",
    },
    {
      name: "typed: a named index-signature type passed through unchanged",
      code: "export interface Row { readonly id: string; readonly [key: string]: unknown }\ndeclare const read: () => Row\nexport const row: Row = read()",
    },
    {
      name: "typed: a known value into an anonymous object needs syntactic evidence",
      code: "interface Point { readonly x: number }\ndeclare const point: () => Point\nexport const p: { x: number } = point()",
    },
    {
      name: "a caller's same-named type parameter is not captured",
      code: "type Id<T> = T\nexport const pass = <T>(x: T): Id<T | null> => x",
    },
    {
      name: "a generic alias of a generic alias terminates",
      code: "type Dict<T> = Record<string, T>\ntype Nullable<T> = Dict<T | null>\nexport const empty = <T>(): Nullable<T> => ({})",
      settings: untyped,
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    {
      code: "export const value: unknown = {}",
      errors: [binding("value", "unknown")],
    },
    {
      code: "export const value: unknown = 1",
      errors: [binding("value", "unknown")],
    },
    {
      code: "export const value: unknown = -1",
      errors: [binding("value", "unknown")],
    },
    {
      code: "export const value: object = []",
      errors: [binding("value", "object")],
    },
    {
      code: "export const value: {} = 'text'",
      errors: [binding("value", "object")],
    },
    {
      code: "export const fields: Record<string, unknown> = { id: 1 }",
      errors: [binding("fields", "open dictionary")],
    },
    {
      name: "a Record type declared in an unrelated function leaves the global",
      code: 'export const data: Record<string, number> = { a: 1 }\nexport const inner = (): string => {\n  type Record = string\n  const x: Record = "hi"\n  return x\n}',
      settings: untyped,
      errors: [binding("data", "open dictionary")],
    },
    {
      code: "type Command = () => void\nexport const commands: Record<string, Command> = { start: () => {} }",
      errors: [binding("commands", "open dictionary")],
    },
    {
      code: "export const scores: Record<number, number> = { 1: 2 }",
      errors: [binding("scores", "open dictionary")],
    },
    {
      code: "export const fields: Readonly<{ [key: string]: unknown }> = { id: 1 }",
      errors: [binding("fields", "open dictionary")],
    },
    {
      code: "export const fields: { [K in string]: number } = { a: 1 }",
      errors: [binding("fields", "open dictionary")],
    },
    {
      code: "type Fields = Record<PropertyKey, object>\nexport const fields: Fields = { a: {} }",
      errors: [binding("fields", "open dictionary")],
    },
    {
      code: "export const user: { readonly id: string } = { id: 'a' }",
      errors: [binding("user", "anonymous object")],
    },
    {
      code: "type Dictionary<T> = Record<string, T>\nexport const counts: Dictionary<number> = { a: 1 }",
      errors: [binding("counts", "generic container")],
    },
    {
      code: "const source = { id: 1 }\nconst alias = source\nexport const value: unknown = alias",
      errors: [binding("value", "unknown")],
    },
    {
      code: "let value: unknown\nvalue = { id: 1 }\nexport { value }",
      errors: [binding("value", "unknown")],
    },
    {
      code: "export class Registry { #cache: unknown = new Map<string, number>() }",
      errors: [error("property `cache`", "unknown")],
    },
    {
      code: "export class Registry { accessor cache: unknown = new Map<string, number>() }",
      errors: [error("property `cache`", "unknown")],
    },
    {
      code: "export const box = (): object => ({ id: 1 })",
      errors: [error("return value of `box`", "object")],
    },
    {
      code: "export function build(): unknown { if (Math.random() > 0.5) { return [1] } return 'a' }",
      errors: [
        error("return value of `build`", "unknown"),
        error("return value of `build`", "unknown"),
      ],
    },
    {
      code: "export const read = (): { readonly id: string } => ({ id: 'a' })",
      errors: [error("return value of `read`", "anonymous object")],
    },
    {
      code: "export const value = { id: 1 } as unknown",
      errors: [error("assertion", "unknown")],
    },
    {
      code: "export const value = { id: 1 } as Record<string, number>",
      errors: [error("assertion", "open dictionary")],
    },
    {
      code: "export const value = <object>[1]",
      errors: [error("assertion", "object")],
    },
    {
      code: "export const isUser = (value: unknown): value is { id: string } => typeof value === 'object'\nexport const ok = isUser({ id: 'a' })",
      errors: [error("argument for parameter `value` of `isUser`", "unknown")],
    },
    {
      code: "function isUser(value: string | unknown): value is { id: string } { return typeof value === 'object' }\ninterface User { readonly id: string }\nexport const check = (user: User) => isUser(user)",
      errors: [error("argument for parameter `value` of `isUser`", "unknown")],
    },
    {
      code: "interface User { readonly id: string }\ndeclare function make(): User\nconst isUser = (value: unknown): value is User => typeof value === 'object'\nexport const ok = isUser(make())",
      errors: [error("argument for parameter `value` of `isUser`", "unknown")],
    },
    {
      name: "typed: a call whose type is known",
      code: "declare const count: () => number\nexport const value: unknown = count()",
      errors: [binding("value", "unknown")],
    },
    {
      name: "typed: a narrower value into a union holding object still widens",
      code: "export type Choice = object | string\ndeclare const read: () => number\nexport const next = (): Choice | number => read()",
      errors: [error("return value of `next`", "object")],
    },
    {
      name: "typed: an alias of unknown",
      code: "type Anything = unknown\nconst source = { id: 1 }\nexport const value: Anything = source",
      errors: [binding("value", "unknown")],
    },
    {
      name: "typed: a generic alias instantiated with unknown",
      code: "type Identity<T> = T\nexport const value: Identity<unknown> = 1",
      errors: [binding("value", "unknown")],
    },
    {
      name: "without types a literal is known",
      code: "type Anything = unknown\nexport const value: Anything = 'text'",
      settings: untyped,
      errors: [binding("value", "unknown")],
    },
    {
      name: "without types a returned literal is known",
      code: "export const box = (): object => ({ id: 1 })",
      settings: untyped,
      errors: [error("return value of `box`", "object")],
    },
  ].map((test) => ({ ...test, filename })),
})
