import { ruleTester } from "../../../../test/rule-tester.ts"
import { noErrorMessageMatching } from "./no-error-message-matching.ts"

const imports = `import { Effect } from "effect"\n`
const errors = [{ messageId: "messageMatch" }]

ruleTester("ts").run("no-error-message-matching", noErrorMessageMatching, {
  valid: [
    `${imports}export const a = work.pipe(Effect.catchTag("RateLimitedError", () => Effect.void))`,
    `${imports}export const b = (e: { code?: string }) => e.code === "23505"`,
    `${imports}export const c = (e: Error) => \`failed: \${e.message}\``,
    `${imports}export const d = (e: Error, other: Error) => e.message === other.message`,
    `${imports}export const f = (e: Error) => e.message.slice(0, 120)`,
    `${imports}export const g = (e: Error) => \`x\${e}\`.includes("rate limit")`,
    `${imports}export const h = (e: Error, known: Array<string>) => known.includes(e.message)`,
    `${imports}const String = (value: unknown) => ({ includes: (text: string) => value === text })
     export const i = (e: Error) => String(e).includes("rate limit")`,
    `export const j = (e: Error) => e.message.includes("rate limit")`,
  ],
  invalid: [
    `${imports}export const a = (e: Error) => e.message.includes("rate limit")`,
    `${imports}export const b = (e: Error) => e.message.toLowerCase().trim().includes("rate limit")`,
    `${imports}export const c = (e: Error) => /timed out/i.test(e.message)`,
    `${imports}export const d = (e: Error) => e.message === "Not Found"`,
    `${imports}export const e = (e?: Error) => \`gone\` !== e?.message`,
    `${imports}export const f = (error: Error) => { switch (error.message) { case "x": return 1 } return 0 }`,
    `${imports}export const g = (e: unknown) => String(e).startsWith("ECONNRESET")`,
    `${imports}export const h = (e: unknown) => /reset/.test(\`\${e}\`)`,
    `${imports}export const i = (e: Error) => e.message.indexOf("quota") !== -1`,
    `${imports}export const j = (e: Error) => ["Not Found", "Gone"].includes(e.message)`,
    `${imports}export const k = (e: unknown) => String(e) === "AbortError"`,
    `${imports}export const l = (e: unknown) => String(e).toLowerCase().includes("reset")`,
    `import * as Fx from "effect/Effect"\nexport const m = (e: Error) => e.message.endsWith("timeout")`,
  ].map((code) => ({ code, errors })),
})
