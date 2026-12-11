import { ruleTester } from "../../../../test/rule-tester.ts"
import { noUnknownParameters } from "./no-unknown-parameters.ts"

const filename = "packages/core/src/x.ts"
const untyped = { dahaleez: { typeAware: false } }
const error = (parameter: string) => ({
  messageId: "unknownParameter",
  data: { parameter },
})
const schema = 'import { Schema } from "effect"\n'

ruleTester("ts").run("no-unknown-parameters", noUnknownParameters, {
  valid: [
    "export const parse = (value: string | number) => value",
    "export function isString(value: unknown): value is string { return typeof value === 'string' }",
    "export function assertString(value: unknown): asserts value is string { if (typeof value !== 'string') throw new Error('x') }",
    "export type Guard = (value: unknown) => value is string",
    "export declare function isNumber(value: unknown): value is number",
    "export const wrap = (error: unknown) => new LoadError({ cause: error })",
    "export class LoadError extends Error { constructor(readonly cause: unknown) { super('load failed') } }",
    "export const onFailure = (handleError: (reason: unknown) => void) => handleError",
    "export const run = (p: Promise<string>) => p.catch((caught: unknown) => describe(caught))",
    "export const settle = (p: Promise<string>) => p.then((value) => ({ value }), (rejected: unknown) => ({ rejected }))",
    'process.on("message", (message: unknown) => handle(message))',
    "export const program = Effect.tryPromise({ try: () => load(), catch: (thrown: unknown) => new LoadError({ thrown }) })",
    {
      name: "a body that narrows the value is the boundary",
      code: "export const toText = (value: unknown) => { if (typeof value === 'string') return value; return 'none' }",
    },
    {
      name: "a parameter decoded through a Schema guard",
      code: `${schema}export const named = (input: unknown) => Schema.is(Schema.String)(input)`,
    },
    {
      name: "a parameter decoded through an aliased Schema import",
      code: 'import { Schema as S } from "effect"\nexport const parse = (input: unknown) => S.decodeUnknownSync(S.String)(input)',
    },
    {
      name: "a body that calls a same-file type guard",
      code: "const isPair = (value: unknown): value is [number, number] => Array.isArray(value)\nexport const first = (value: unknown) => (isPair(value) ? value[0] : 0)",
    },
    {
      name: "a body that calls an imported guard named for what it checks",
      code: 'import { isRecord } from "./guards"\nexport const fields = (value: unknown) => (isRecord(value) ? value : {})',
    },
    {
      name: "a parameter handed to .parse",
      code: "export const parse = (input: unknown) => Body.parse(input)",
    },
    {
      name: "a parameter forwarded only to String or JSON.stringify",
      code: "export const text = (value: unknown) => String(value)\nexport const json = (value: unknown) => JSON.stringify(value)",
    },
    {
      name: "an overload implementation",
      code: "export function load(id: string): string\nexport function load(id: number): number\nexport function load(id: unknown) { return id }",
    },
    {
      name: "a method a supertype fixes",
      code: 'import type { Encoder } from "./encoder"\nexport class Json implements Encoder { encode(value: unknown) { return describe(value) } }',
    },
    {
      name: "a held Schema decoder, whatever else reads the value",
      code: `${schema}const decode = Schema.decodeUnknownSync(Schema.String)\nexport const parse = (input: unknown) => { log(input); return decode(input) }`,
    },
    {
      name: "a generic parameter",
      code: "export const first = <T>(items: ReadonlyArray<T>) => items[0]",
    },
    {
      name: "a rest of unknowns",
      code: "export const log = (...parts: Array<unknown>) => print(parts)",
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    {
      code: "export function parse(value: unknown): void { use(value) }",
      errors: [error("value")],
    },
    {
      code: "export const parse = (value: string | unknown) => use(value)",
      errors: [error("value")],
    },
    {
      code: "export type Loader = (input: unknown) => void",
      errors: [error("input")],
    },
    {
      code: "export interface Store { save(record: unknown): void }",
      errors: [error("record")],
    },
    {
      name: "a guard's other parameters are not its subject",
      code: "export function isString(value: unknown, options: unknown): value is string { return typeof value === 'string' && use(options) }",
      errors: [error("options")],
    },
    {
      name: "a destructured parameter names its pattern",
      code: "export function parse({ value }: unknown = {}): void { use(value) }",
      errors: [error("{ value }")],
    },
    {
      name: "a parameter only passed along",
      code: "export const forward = (input: unknown) => { log(input); return save(input) }",
      errors: [error("input")],
    },
    {
      name: "a helper without a type predicate is not a guard",
      code: "const check = (value: unknown) => value !== null\nexport const forward = (input: unknown) => check(input)",
      errors: [error("value"), error("input")],
    },
    {
      name: "a Schema from a local is not the module",
      code: "const Schema = { is: (_s: string) => (u: string) => u === '' }\nexport const named = (input: unknown) => Schema.is('S')(input)",
      errors: [error("input")],
    },
    {
      name: "a .then fulfilment handler outside a call is still a callback",
      code: "export const handler = (value: unknown) => describe(value)",
      errors: [error("value")],
    },
    {
      name: "typed: an alias of unknown",
      code: "type Payload = unknown\nexport const save = (payload: Payload) => store(payload)",
      errors: [error("payload")],
    },
    {
      name: "typed: a generic alias instantiated with unknown",
      code: "type Identity<T> = T\nexport const save = (payload: Identity<unknown>) => store(payload)",
      errors: [error("payload")],
    },
    {
      name: "without types a local alias chain still resolves",
      code: "type Payload = unknown\nexport const save = (payload: Payload) => store(payload)",
      settings: untyped,
      errors: [error("payload")],
    },
  ].map((test) => ({ ...test, filename })),
})
