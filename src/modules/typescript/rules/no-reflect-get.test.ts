import { ruleTester } from "../../../../test/rule-tester.ts"
import { noReflectGet } from "./no-reflect-get.ts"

const errors = [{ messageId: "reflectGet" }]

ruleTester().run("no-reflect-get", noReflectGet, {
  valid: [
    "export const read = (value: { key: string }) => value.key",
    "export const read = (value: Record<string, string>, key: string) => value[key]",
    "export const keys = (value: object) => Reflect.ownKeys(value)",
    {
      name: "a local Reflect shadows the global",
      code: "const Reflect = { get: (key: string) => key }\nexport const value = Reflect.get('a')",
    },
    {
      name: "an import named Reflect",
      code: "import { Reflect } from './reflect'\nexport const value = Reflect.get('a')",
    },
    "export const read = (map: Map<string, number>) => map.get('a')",
  ],
  invalid: [
    "export const read = (value: object) => Reflect.get(value, 'key')",
    "export const read = (value: object) => Reflect['get'](value, 'key')",
    "export const read = (value: object) => Reflect?.get(value, 'key')",
    {
      name: "aliasing the method",
      code: "export const get = Reflect.get",
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, errors } : { ...test, errors }
  ),
})
