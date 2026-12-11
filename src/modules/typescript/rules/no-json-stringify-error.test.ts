import { ruleTester } from "../../../../test/rule-tester.ts"
import { noJsonStringifyError } from "./no-json-stringify-error.ts"

const filename = "packages/core/src/x.ts"
const untyped = { dahaleez: { typeAware: false } }
const errors = [{ messageId: "stringifyError" }]

ruleTester("ts").run("no-json-stringify-error", noJsonStringifyError, {
  valid: [
    {
      code: "try { run() } catch (err) { JSON.stringify({ error: err instanceof Error ? err.message : String(err) }) }",
    },
    { code: "export const text = JSON.stringify({ id: 1, name: 'a' })" },
    {
      code: "const error = new Error('lost', { cause: 'kept' })\nexport const cause = JSON.stringify(error.cause)",
    },
    {
      name: "an own toJSON owns the serialization",
      code: "export const text = JSON.stringify({ error: new Error('lost'), toJSON: () => ({ message: 'kept' }) })",
    },
    {
      name: "a replacer owns the serialization",
      code: "declare const replacer: (key: string, value: unknown) => unknown\nexport const text = JSON.stringify(new Error('lost'), replacer)",
    },
    {
      name: "an error class with its own toJSON",
      code: "class ApiError extends Error { toJSON() { return { message: this.message } } }\nexport const text = JSON.stringify(new ApiError('x'))",
    },
    {
      name: "a local named JSON is not the global",
      code: "const JSON = { stringify: (value: unknown) => String(value) }\nexport const text = JSON.stringify(new Error('lost'))",
    },
    {
      name: "a local named Error is not the native one",
      code: "class Error { message = 'kept' }\nexport const text = JSON.stringify(new Error())",
      settings: untyped,
    },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    { code: "try { run() } catch (err) { JSON.stringify({ error: err }) }" },
    { code: "try { run() } catch (err) { JSON.stringify(err) }" },
    { code: "export const text = JSON.stringify(new Error('lost'))" },
    {
      code: "const value = new TypeError('lost')\nexport const text = JSON.stringify(value)",
    },
    {
      code: "export const text = JSON.stringify([new RangeError('lost')], undefined, 2)",
    },
    {
      name: "typed: an Error-typed parameter",
      code: "export const describe = (error: Error) => JSON.stringify({ error })",
    },
    {
      name: "typed: a subclass",
      code: "class ApiError extends Error {}\nexport const describe = (error: ApiError | undefined) => JSON.stringify(error)",
    },
  ].map((test) => ({ ...test, filename, errors })),
})
