import { ruleTester } from "../../../../test/rule-tester.ts"
import { maxCognitiveComplexity } from "./max-cognitive-complexity.ts"

const filename = "packages/core/src/x.tsx"

const guards = (count: number): string =>
  `export const pick = (value: number) => {
${Array.from({ length: count }, (_, index) => `  if (value === ${index}) return ${index}`).join("\n")}
  return -1
}
`

ruleTester("tsx").run("max-cognitive-complexity", maxCognitiveComplexity, {
  valid: [
    {
      name: "no branches",
      options: [1],
      code: "export const sum = (a: number, b: number) => a + b\n",
    },
    {
      name: "flat guards at the cap",
      options: [3],
      code: "export const rank = (a: number, b: number) => {\n  if (a > 0) return 1\n  if (b > 0) return 2\n  if (a === b) return 3\n  return 0\n}\n",
    },
    {
      name: "a switch costs one point, not one per case",
      options: [1],
      code: 'export const weight = (value: string) => {\n  switch (value) {\n    case "a":\n      return 1\n    case "b":\n      return 2\n    default:\n      return 0\n  }\n}\n',
    },
    {
      name: "an else if is the next branch",
      options: [3],
      code: "export const rank = (value: number) => {\n  if (value === 1) return 1\n  else if (value === 2) return 2\n  else return 0\n}\n",
    },
    {
      name: "a run of like operators is one decision",
      options: [2],
      code: "export const ready = (a: boolean, b: boolean, c: boolean) => {\n  if (a && b && c) return 1\n  return 0\n}\n",
    },
    {
      name: "?? is not a decision",
      options: [1],
      code: 'export const label = (a?: string, b?: string) => a ?? b ?? "anon"\n',
    },
    {
      name: "a callback carries its own nesting",
      options: [1],
      code: "export const defer = (rows: number[], out: Array<() => number>) => {\n  for (const row of rows) {\n    out.push(() => {\n      if (row > 0) return row\n      return 0\n    })\n  }\n}\n",
    },
    {
      name: "one ternary in JSX",
      options: [1],
      code: "export const Badge = ({ on }: { on: boolean }) => <div>{on ? <b /> : <i />}</div>\n",
    },
    { name: "a function at the default cap", code: guards(20) },
  ].map((test) => ({ ...test, filename })),
  invalid: [
    {
      name: "one flat guard past the cap",
      options: [2],
      code: "export const rank = (a: number, b: number) => {\n  if (a > 0) return 1\n  if (b > 0) return 2\n  if (a === b) return 3\n  return 0\n}\n",
      errors: [{ messageId: "tooComplex", data: { total: 3, max: 2 } }],
    },
    {
      name: "depth is what costs",
      options: [6],
      code: 'export const priceOf = (rows: number[], tier?: string) => {\n  let total = 0\n  for (const row of rows) {\n    if (row > 0) {\n      if (tier === "pro") {\n        total += row * 0.8\n      } else {\n        total += row\n      }\n    }\n  }\n  return total\n}\n',
      errors: [{ messageId: "tooComplex", data: { total: 7, max: 6 } }],
    },
    {
      name: "an else costs a point",
      options: [1],
      code: "export const rank = (value: number) => {\n  if (value === 1) return 1\n  else return 0\n}\n",
      errors: [{ messageId: "tooComplex", data: { total: 2, max: 1 } }],
    },
    {
      name: "mixed operators are two decisions",
      options: [1],
      code: "export const ready = (a: boolean, b: boolean, c: boolean) => (a && b) || c\n",
      errors: [{ messageId: "tooComplex", data: { total: 2, max: 1 } }],
    },
    {
      name: "a nested ternary costs its depth",
      options: [2],
      code: "export const Badge = ({ on, muted }: { on: boolean; muted: boolean }) =>\n  on ? <b /> : muted ? <i /> : <u />\n",
      errors: [{ messageId: "tooComplex", data: { total: 3, max: 2 } }],
    },
    {
      name: "loops and a catch each cost a point",
      options: [4],
      code: "export const drain = (queue: number[], seen: Record<string, boolean>) => {\n  while (queue.length > 0) queue.pop()\n  do {\n    queue.push(1)\n  } while (queue.length < 2)\n  for (const key in seen) delete seen[key]\n  for (let index = 0; index < 2; index++) queue.push(index)\n  try {\n    queue.pop()\n  } catch {\n    queue.push(0)\n  }\n}\n",
      errors: [{ messageId: "tooComplex", data: { total: 5, max: 4 } }],
    },
    {
      name: "the callback reports, not its holder",
      options: [1],
      code: 'export const named = (values: number[]) =>\n  values.map((value) => {\n    if (value === 1) return "one"\n    if (value === 2) return "two"\n    return "many"\n  })\n',
      errors: [
        { messageId: "tooComplex", line: 2, data: { total: 2, max: 1 } },
      ],
    },
    {
      name: "a class method is scored",
      options: [1],
      code: "export class Rank {\n  of(value: number) {\n    if (value === 1) return 1\n    if (value === 2) return 2\n    return 0\n  }\n}\n",
      errors: [{ messageId: "tooComplex", line: 2 }],
    },
    {
      name: "one point past the default cap",
      code: guards(21),
      errors: [
        { messageId: "tooComplex", line: 1, data: { total: 21, max: 20 } },
      ],
    },
  ].map((test) => ({ ...test, filename })),
})
