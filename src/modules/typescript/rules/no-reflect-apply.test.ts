import { ruleTester } from "../../../../test/rule-tester.ts"
import { noReflectApply } from "./no-reflect-apply.ts"

const errors = [{ messageId: "reflectApply" }]

ruleTester().run("no-reflect-apply", noReflectApply, {
  valid: [
    "export const run = (fn: (a: number) => number) => fn(1)",
    "export const run = (fn: (this: Date) => number, at: Date) => fn.call(at)",
    "export const has = (value: object) => Reflect.has(value, 'key')",
    {
      name: "a local Reflect shadows the global",
      code: "const Reflect = { apply: (fn: () => void) => fn() }\nReflect.apply(() => {})",
    },
    {
      name: "a parameter named Reflect",
      code: "export const run = (Reflect: { apply: () => void }) => Reflect.apply()",
    },
    "export const apply = (value: { apply: () => void }) => value.apply()",
  ],
  invalid: [
    "export const run = (fn: () => number) => Reflect.apply(fn, undefined, [])",
    "export const run = (fn: () => number) => Reflect['apply'](fn, undefined, [])",
    {
      name: "aliasing the method",
      code: "export const apply = Reflect.apply",
    },
    {
      name: "through a type wrapper",
      code: "export const run = (fn: () => number) => (Reflect as typeof Reflect).apply(fn, undefined, [])",
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, errors } : { ...test, errors }
  ),
})
