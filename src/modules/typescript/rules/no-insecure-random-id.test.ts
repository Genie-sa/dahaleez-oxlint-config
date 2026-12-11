import { ruleTester } from "../../../../test/rule-tester.ts"
import { noInsecureRandomId } from "./no-insecure-random-id.ts"

const filename = "packages/core/src/x.ts"
const errors = [{ messageId: "insecureRandom" }]

ruleTester("ts").run("no-insecure-random-id", noInsecureRandomId, {
  valid: [
    "export const sessionToken = crypto.randomUUID()",
    "export const jitter = Math.random() * 100",
    "export const sampled = Math.random() < 0.1",
    "export const userId = Math.random() < 0.5 ? first : second",
    "export const cacheKey = Math.floor(Math.random() * 10)",
    "export const pick = <T>(items: Array<T>) => items[Math.floor(Math.random() * items.length)]",
    "export const delay = (attempt: number) => attempt * 100 * Math.random()",
    "export const ratio = Math.random().toFixed(2)",
    {
      name: "a local named Math is not the global",
      code: "const Math = { random: () => 4 }\nexport const token = Math.random()",
    },
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    "export const sessionToken = Math.random()",
    `export const requestId = \`\${Date.now()}-\${Math.random()}\``,
    "export const REQUEST_ID = String(Math.random())",
    "export const apiKey = Math.random().toFixed(10)",
    "export const id = Math.random().toString(36).slice(2)",
    "export const label = Math.random().toString(16)",
    "export const user = { id: Math.floor(Math.random() * 1e9) }",
    "export class Session { nonce = Math.random() }",
    "let csrf = ''\ncsrf = Math.random().toFixed(8)",
    "export const makeToken = () => Math.random().toFixed(12)",
    "export function generateSecret() { return String(Math.random()) }",
    "setSessionId(Math.random())",
    "export function newToken(seeded: boolean) { if (seeded) { return String(Math.random()) } return '' }",
  ].map((code) => ({ code, filename, errors })),
})
