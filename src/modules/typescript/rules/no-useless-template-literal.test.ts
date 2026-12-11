import { ruleTester } from "../../../../test/rule-tester.ts"
import { noUselessTemplateLiteral } from "./no-useless-template-literal.ts"

const filename = "packages/core/src/x.ts"

ruleTester("ts").run("no-useless-template-literal", noUselessTemplateLiteral, {
  valid: [
    `export const greeting = \`hello \${name}\``,
    "export const query = sql`select 1`",
    'export const quoted = `say "hi"`',
    "export const apostrophe = `it's`",
    "export const escaped = `a\\tb`",
    "export const multiline = `one\ntwo`",
    'export const plain = "hello"',
    `export type Key = \`prefix-\${string}\``,
  ].map((code) => ({ code, filename })),
  invalid: [
    {
      code: "export const greeting = `hello`",
      output: 'export const greeting = "hello"',
    },
    { code: "export const empty = ``", output: 'export const empty = ""' },
    {
      code: "export const dollar = `costs $5 {ok}`",
      output: 'export const dollar = "costs $5 {ok}"',
    },
  ].map((test) => ({
    ...test,
    filename,
    errors: [{ messageId: "uselessTemplate" }],
  })),
})
