import { ruleTester } from "../../../../test/rule-tester.ts"
import { noRawGlobals } from "./no-raw-globals.ts"

const imports = 'import { Clock, Effect } from "effect"\n'

const invalid = (code: string, messageId: string, name: string) => ({
  code: `${imports}${code}`,
  errors: [{ messageId, data: { name } }],
})

ruleTester().run("no-raw-globals", noRawGlobals, {
  valid: [
    'import { randomBytes } from "node:crypto"\nrandomBytes(4)',
    `${imports}import { randomBytes } from "node:crypto"\nconst f = (randomBytes) => randomBytes(4)`,
    `${imports}import * as crypto from "node:crypto"\ncrypto.createHash("sha256")`,
    `${imports}import { SecureRandom } from "effect/crypto"\nSecureRandom.randomBytesUnsafe(4)`,
    "export const load = () => fetch(url)\n",
    "export const now = () => Date.now()\n",
    "console.log(value)\n",
    `${imports}export const now = Clock.currentTimeMillis\n`,
    `${imports}export const parsed = new Date(input)\n`,
    `${imports}export const wait = Effect.sleep("1 second")\n`,
    `${imports}const fetch = (url: string) => url\nexport const load = () => fetch(url)\n`,
    `${imports}export const make = (console: { log: (value: unknown) => void }) => console.log(value)\n`,
    `${imports}export const read = (process: { env: unknown }) => process.env\n`,
    `${imports}export const client = { fetch: () => undefined, setTimeout: 1 }\nclient.fetch()\n`,
    `${imports}export const max = Math.max(1, 2)\n`,
    `${imports}export const cwd = process.cwd()\n`,
    'import * as Fx from "effect/Effect"\nexport const wait = Fx.sleep("1 second")\n',
  ],
  invalid: [
    invalid(
      'import { randomBytes as bytes } from "node:crypto"\nbytes(4)',
      "secureRandom",
      "crypto.randomBytes"
    ),
    invalid(
      'import * as c from "crypto"\nc.randomUUID()',
      "secureRandom",
      "crypto.randomUUID"
    ),
    invalid(
      'import crypto from "node:crypto"\ncrypto.randomBytes(4)',
      "secureRandom",
      "crypto.randomBytes"
    ),
    invalid("export const load = () => fetch(url)\n", "fetch", "fetch"),
    invalid("export const http = fetch\n", "fetch", "fetch"),
    invalid("setTimeout(run, 100)\n", "timer", "setTimeout"),
    invalid("setInterval(run, 100)\n", "timer", "setInterval"),
    invalid("setImmediate(run)\n", "microtask", "setImmediate"),
    invalid("queueMicrotask(run)\n", "microtask", "queueMicrotask"),
    invalid("export const now = Date.now()\n", "clock", "Date.now"),
    invalid("export const now = new Date()\n", "clock", "new Date()"),
    invalid("export const now = Date()\n", "clock", "Date()"),
    invalid("export const t = performance.now()\n", "clock", "performance.now"),
    invalid("export const n = Math.random()\n", "random", "Math.random"),
    invalid(
      "export const id = crypto.randomUUID()\n",
      "secureRandom",
      "crypto.randomUUID"
    ),
    invalid(
      "export const bytes = crypto.getRandomValues(new Uint8Array(4))\n",
      "secureRandom",
      "crypto.getRandomValues"
    ),
    invalid("export const port = process.env.PORT\n", "env", "process.env"),
    invalid('export const port = process.env["PORT"]\n', "env", "process.env"),
    invalid("console.log(value)\n", "console", "console.log"),
    invalid("console.error(value)\n", "console", "console.error"),
    {
      code: 'import * as Fx from "effect/Effect"\nexport const run = () => Effect.sync(() => console.warn(value))\n',
      errors: [{ messageId: "console" }],
    },
  ],
})
