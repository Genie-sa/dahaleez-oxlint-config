import { ruleTester } from "../../../../test/rule-tester.ts"
import { requireReadableSpacing } from "./require-readable-spacing.ts"

const errors = [{ messageId: "spacing" }]

ruleTester().run("require-readable-spacing", requireReadableSpacing, {
  valid: [
    'import x from "x"\nimport y from "y"\n\nexport const sum = x + y',
    "const a = 1\nconst b = 2",
    "export function read(x: string): string\nexport function read(x: number): number\nexport function read(x: unknown) { return x }",
    "const run = () => { const x = load(); return x }",
    "function f() {\n  const x = load()\n\n  return x\n}",
    "function f() {\n  const x = load() // note\n\n  // why: preserve result\n  return x\n}",
    "function f() {\n  if (ready) {\n    return true\n  } else {\n    return false\n  }\n}",
    "const f = () => 1\n\n/**\n * Documented.\n */\nconst g = () => 2",
    'const text = "a"\nconst values = [\n  text\n]',
    {
      code: "function f() {\n  log()\n  return 1\n}",
      options: [{ scope: "top-level" }],
    },
  ],
  invalid: [
    {
      options: [{ scope: "top-level" }],
      code: 'import x from "x"\nuse(x)',
      output: 'import x from "x"\n\nuse(x)',
      errors,
    },
    {
      code: "export const f = () => 1\nexport const g = () => 2",
      output: "export const f = () => 1\n\nexport const g = () => 2",
      errors,
    },
    {
      code: "interface Data {}\nexport const data = {}",
      output: "interface Data {}\n\nexport const data = {}",
      errors,
    },
    {
      code: "function f() {\n  const x = load()\n  return x\n}",
      output: "function f() {\n  const x = load()\n\n  return x\n}",
      errors,
    },
    {
      code: "function f() {\n  log()\r\n  throw error\r\n}",
      output: "function f() {\n  log()\r\n\r\n  throw error\r\n}",
      errors,
    },
    {
      code: "const x = load()\nif (x) use(x)\ndone()",
      output: "const x = load()\n\nif (x) use(x)\n\ndone()",
      errors: [...errors, ...errors],
    },
    {
      code: "const x = 1 // note\n// why: document the operation\nwhile (running) work()",
      output:
        "const x = 1 // note\n\n// why: document the operation\nwhile (running) work()",
      errors,
    },
    {
      code: "const x = 1\n// @ts-expect-error reason\nexport const f = () => x.missing",
      output:
        "const x = 1\n\n// @ts-expect-error reason\nexport const f = () => x.missing",
      errors,
    },
    {
      code: "const x = 1\n/**\n * Doc.\n */\nclass C {}",
      output: "const x = 1\n\n/**\n * Doc.\n */\nclass C {}",
      errors,
    },
  ],
})
