import { ruleTester } from "../../../../test/rule-tester.ts"
import { noUnknownReturns } from "./no-unknown-returns.ts"

const filename = "packages/core/src/x.ts"
const untyped = { dahaleez: { typeAware: false } }
const errors = [{ messageId: "unknownReturn" }]

ruleTester("ts").run("no-unknown-returns", noUnknownReturns, {
  valid: [
    "export const run = <A>(thunk: () => void, value: A) => { thunk(); return value }",
    "export type Fn = <T extends (...args: never) => void>(f: T) => T",
    "interface User { readonly id: string }\nexport function load(user: User): User { return user }",
    "export function infer(input: string) { return input }",
    "export function generic<Value>(value: Value): Value { return value }",
    "type Value = unknown\nexport function generic<Value>(value: Value): Value { return value }",
    "export function cause(input: string): { cause: unknown } { return { cause: input } }",
    "export const isString = (value: unknown): value is string => typeof value === 'string'",
    {
      name: "a local Promise is not the global",
      code: "type Promise<T> = { value: T }\nexport type Loader = () => Promise<unknown>",
    },
    {
      name: "a promise of itself terminates",
      code: "export type Task = Promise<Task> | string\nexport declare const run: () => Task",
      settings: untyped,
    },
    {
      name: "a caller's same-named type parameter stays opaque",
      code: "type Id<T> = T\nexport const pass = <T>(x: T): Id<T | null> => x",
      settings: untyped,
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    "export const run = <A>(thunk: () => unknown, value: A) => { thunk(); return value }",
    "export type Fn = <T extends (...args: never) => unknown>(f: T) => T",
    "export const parseJson = (text: string): unknown => JSON.parse(text)",
    "export const body = async (response: Response): Promise<unknown> => await response.json()",
    "export const mapped = [1].map((n): unknown => n)",
    "export const either = (flag: boolean): string | Promise<unknown> => flag ? 'a' : Promise.resolve(1)",
    "export class Model { toJSON(): unknown { return {} } }",
    "type Later = PromiseLike<unknown>\nexport declare function load(): Later",
    {
      name: "typed: a body narrowing an any-typed value",
      code: "declare const read: () => any\nexport const load = (): unknown => read()",
    },
    {
      name: "an overload implementation",
      code: "export function load(id: string): string\nexport function load(id: unknown): unknown { return id }",
    },
    "export function load(input: string): unknown { return input }",
    "export const load = (input: string): unknown => input",
    "export type Loader = () => unknown",
    "export interface Loader { load(): unknown }",
    "export declare function load(): unknown",
    "export function load(input: string): string | unknown { return input }",
    "export function load(input: string): Promise<unknown> { return Promise.resolve(input) }",
    "type UnknownValue = unknown\nexport function load(input: string): UnknownValue { return input }",
    "export function outer() { type Result = unknown; function load(): Result { return 1 } return load }",
    {
      name: "typed: a generic alias instantiated with unknown",
      code: "type Identity<T> = T\nexport function load(input: string): Identity<unknown> { return input }",
    },
    {
      name: "without types a local alias resolves",
      code: "type Result = unknown\nexport const load = (): Result => 1",
      settings: untyped,
    },
    {
      name: "a promise behind a generic alias",
      code: "type Load<T> = Promise<T>\nexport declare const read: () => Load<unknown>",
    },
    {
      name: "without types a generic alias resolves its argument",
      code: "type Identity<T> = T\nexport const load = (): Identity<unknown> => 1",
      settings: untyped,
    },
  ].map((test) =>
    typeof test === "string"
      ? { code: test, filename, errors }
      : { ...test, filename, errors }
  ),
})
