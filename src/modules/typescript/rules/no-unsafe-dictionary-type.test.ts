import { ruleTester } from "../../../../test/rule-tester.ts"
import { noUnsafeDictionaryType } from "./no-unsafe-dictionary-type.ts"

const filename = "packages/core/src/x.ts"
const untyped = { dahaleez: { typeAware: false } }
const errors = [{ messageId: "unsafeDictionary" }]
const command = "type Command = () => void\n"

ruleTester("ts").run("no-unsafe-dictionary-type", noUnsafeDictionaryType, {
  valid: [
    `${command}export type Commands = Record<string, Command>`,
    `${command}export type Indexed = { [key: string]: Command }`,
    "export type Allowed = Record<string, { readonly payload: unknown }>",
    "export type Index<T> = Record<string, T>",
    "export type Maps = Map<string, unknown>",
    'import type { Record } from "./local"\nexport type A = Record<string, unknown>',
    "type Record<K, V> = { key: K; value: V }\nexport type A = Record<string, unknown>",
    "interface Owner { readonly id: string }\nexport type A = Record<string, Owner>",
    "export type WithSchema<T extends Record<string, unknown>> = (schema: T) => void",
    "export function run<T extends Record<string, unknown>>(input: T): T { return input }",
    "type Dictionary<T> = Record<string, T>\nexport type Commands = Dictionary<() => void>",
    "export type Rows = Record<number, string>",
    "export type Functions = Record<string, () => void>",
    "type Dict<T> = Record<string, T>\nexport type Nullable<T> = Dict<T | null>",
    "type Dict<T> = Record<string, T>\nexport type Frozen<T> = Dict<Readonly<T>>",
    "type Id<T> = T\nexport const pass = <T>(x: T): Id<T | null> => x",
    "export const Record = 2\nexport type Rows = Record<string, string>",
    "export interface Tagged { readonly tag: string; readonly extra?: never }\nexport type Table = Record<string, Tagged>",
  ].map((code) => ({ code, filename })),
  invalid: [
    "export type A = Record<string, unknown>",
    "export type A = { [key: string]: any }",
    "export type A = { readonly [key: string]: unknown }",
    "export interface A { [key: string]: unknown }",
    "export type A = { [K in PropertyKey]: object }",
    "export type A = { readonly [K in string]: unknown }",
    "export type A = Record<string, {}>",
    "export type A = Record<PropertyKey, string | unknown>",
    "export type A = Readonly<Record<string, unknown>>",
    "interface Escape {}\nexport type A = Record<string, Escape>",
    "type Escape = unknown\nexport type A = Record<string, Escape>",
    "type Key = string\nexport type A = Record<Key, unknown>",
    "export const value: Record<string, unknown> = {}",
    "export const read = (input: Record<string, unknown>) => input",
    "export type Rows = Record<number, unknown>",
    'type Permission = "admin" | "user"\nexport type Levels = Record<Permission, unknown>',
    'export type Exhaustive = { [K in "a" | "b"]: unknown }',
    `export type Prefixed = Record<\`x-\${string}\`, unknown>`,
    "export type Renamed<T> = { [K in keyof T as `get${string & K}`]: unknown }",
    "export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null",
    "export type IsRecord<T> = T extends Record<string, unknown> ? true : false",
    "export type WithDefault<T = Record<string, unknown>> = (input: T) => void",
    "export type A = Record<string, unknown & {}>",
    "export type A = Record<string, any & { readonly id: string }>",
    "export type A = Partial<Record<string, unknown>>",
    "export type A = Record<string, Record<string, string> | unknown>",
    "type Escape = { readonly hidden?: never }\nexport type A = Record<string, Escape>",
    {
      name: "a generic alias instantiated into a dictionary of unknown",
      code: "type Dictionary<T> = Record<string, T>\nexport type A = Dictionary<unknown>",
    },
    {
      name: "a generic alias given an unsafe value explicitly",
      code: "type Dictionary<K extends PropertyKey, T = unknown> = { [key in K]: T }\nexport type A = Dictionary<string, object>",
    },
    {
      name: "a generic alias whose omitted argument takes an unsafe default",
      code: "type Dict<T = unknown> = Record<string, T>\nexport type Payload = Dict",
    },
    {
      name: "a caller's type parameter of the same name is not captured",
      code: "type Dict<T> = Record<string, T>\ntype Nullable<T> = Dict<T | null>\nexport type Loose = Nullable<unknown>",
    },
    {
      name: "a wrapped argument keeps its value",
      code: "type Dict<T> = Record<string, T>\nexport type Frozen = Dict<Readonly<unknown>>",
    },
    {
      name: "an interface of only optional never members is empty",
      code: "export interface Empty { tag?: never }\nexport type Table = Record<string, Empty>",
    },
    {
      name: "a type alias in an unrelated function leaves the global Record",
      code: 'export type Payload = Record<string, unknown>\nexport const inner = (): string => {\n  type Record = string\n  const x: Record = "hi"\n  return x\n}',
      settings: untyped,
    },
    {
      name: "the consumer of a reported alias is not reported again",
      code: "type Fields = Record<string, unknown>\nexport const fields: Fields = {}",
    },
    {
      name: "a nested dictionary under a reported one reports once",
      code: "export type A = Record<string, Record<string, unknown> | unknown>",
    },
    {
      name: "typed: a value that resolves to {}",
      code: "export type A = Record<string, NonNullable<unknown>>",
    },
    {
      name: "typed: a generic alias instantiated with unknown",
      code: "type Identity<T> = T\nexport type A = Record<string, Identity<unknown>>",
    },
    {
      name: "without types a local alias resolves",
      code: "type Loose = object\ntype Key = PropertyKey\nexport type A = Record<Key, Loose>",
      settings: untyped,
    },
  ].map((test) =>
    typeof test === "string"
      ? { code: test, filename, errors }
      : { ...test, filename, errors }
  ),
})
