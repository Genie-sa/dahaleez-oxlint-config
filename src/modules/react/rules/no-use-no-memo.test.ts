import { ruleTester } from "../../../../test/rule-tester.ts"
import { noUseNoMemo } from "./no-use-no-memo.ts"

const error = (directive: string, line: number) => ({
  messageId: "noUseNoMemo",
  data: { directive },
  line,
})

ruleTester("tsx").run("no-use-no-memo", noUseNoMemo, {
  valid: [
    '"use client"\nexport const Card = () => {\n  "use memo"\n  return null\n}\n',
    'export const note = () => {\n  const reason = "use no memo"\n  return reason\n}\n',
    'export const Chart = () => {\n  render();\n  "use no memo"\n  return null\n}\ndeclare const render: () => void\n',
  ],
  invalid: [
    {
      code: 'export const Chart = () => {\n  "use no memo"\n  return null\n}\n',
      errors: [error("use no memo", 2)],
    },
    {
      code: '"use no memo"\nexport const Chart = () => null\n',
      errors: [error("use no memo", 1)],
    },
    {
      code: "export function Chart() {\n  'use no forget'\n  return null\n}\n",
      errors: [error("use no forget", 2)],
    },
  ],
})
