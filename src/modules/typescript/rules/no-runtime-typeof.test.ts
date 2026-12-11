import { ruleTester } from "../../../../test/rule-tester.ts"
import { noRuntimeTypeof } from "./no-runtime-typeof.ts"

const filename = "packages/core/src/x.ts"
const untyped = { dahaleez: { typeAware: false } }
const errors = [{ messageId: "runtimeTypeof" }]

ruleTester("ts").run("no-runtime-typeof", noRuntimeTypeof, {
  valid: [
    'export const isServer = typeof document === "undefined"',
    'declare const config: { mode?: string }\nexport const hasMode = typeof config.mode !== "undefined"',
    'export const inBrowser = typeof window === "object"',
    'export const isString = (value: unknown): value is string => typeof value === "string"',
    'export function assertString(value: string | number): asserts value is string { if (typeof value !== "string") throw new Error("x") }',
    'export const describe = (input: unknown) => (typeof input === "string" ? input : "other")',
    'export const loose = (input: any) => typeof input === "number"',
    'export const resolve = <T>(value: T | (() => T)) => (typeof value === "function" ? "lazy" : "eager")',
    'export const fail = () => { try { run() } catch (caught) { return typeof caught === "string" ? caught : "error" } }',
    "export const types = (value: { id: string }) => value.id",
    {
      name: "typed: a value read off unknown data",
      code: 'declare const body: Record<string, unknown>\nexport const id = typeof body.id === "string" ? body.id : ""',
    },
    {
      name: "without types an unknown annotation is a boundary",
      code: 'type Raw = unknown\nexport const parse = (input: Raw) => typeof input === "string"',
      settings: untyped,
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    'export const format = (value: string) => (typeof value === "string" ? value : String(value))',
    'declare const input: Date | Array<string>\nif (typeof input === "object") use(input)',
    'export const isString = (value: number): value is never => { const check = () => typeof value === "string"; return check() }',
    {
      name: "a local that shadows a global is not a host probe",
      code: 'export const f = (window: { a: 1 }) => typeof window === "object"',
    },
    {
      name: "typed: a known type read off a structure",
      code: 'declare const user: { id: number }\nexport const id = typeof user.id === "number"',
    },
    {
      name: "typed: an alias of a single known type",
      code: 'type Id = string\nexport const f = (id: Id) => typeof id === "string"',
    },
    {
      name: "without types a single annotated type",
      code: 'export const f = (value: Date) => typeof value === "object"',
      settings: untyped,
    },
  ].map((test) =>
    typeof test === "string"
      ? { code: test, filename, errors }
      : { ...test, filename, errors }
  ),
})
