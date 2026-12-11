import { ruleTester } from "../../../../test/rule-tester.ts"
import { preferArrayGuards } from "./prefer-array-guards.ts"

const imports = 'import { Array as Arr } from "effect"\n'
const invalid = (code: string, guard: string) => ({
  code: `${imports}${code}`,
  errors: [{ messageId: "arrayGuard", data: { guard } }],
})

ruleTester().run("prefer-array-guards", preferArrayGuards, {
  valid: [
    "const xs = [1]; xs.length > 0",
    `${imports}const xs = [1]; Arr.isReadonlyArrayNonEmpty(xs)`,
    `${imports}const xs = [1]; xs.length > 1`,
    `${imports}const xs = [1]; xs.length >= 0`,
    `${imports}const f = (xs: string) => xs.length === 0`,
    `${imports}const f = (xs: Uint8Array) => xs.length > 0`,
    `${imports}type Array<T> = { length: number }; const f = (xs: Array<string>) => xs.length === 0`,
    `${imports}const f = (xs: string[] | undefined) => xs?.length !== 0`,
    `${imports}const xs = [1]; const f = (xs) => xs.length === 0`,
  ],
  invalid: [
    invalid("const xs = [1]; xs.length === 0", "isReadonlyArrayEmpty"),
    invalid(
      "const f = (xs: readonly string[]) => xs.length > 0",
      "isReadonlyArrayNonEmpty"
    ),
    invalid(
      'const f = (xs: ReadonlyArray<string>) => 0 !== xs["length"]',
      "isReadonlyArrayNonEmpty"
    ),
    invalid(
      "const xs = [1]; 0 < xs.filter(ok).length",
      "isReadonlyArrayNonEmpty"
    ),
    invalid("const xs = [1]; 0 === xs.length", "isReadonlyArrayEmpty"),
  ],
})
