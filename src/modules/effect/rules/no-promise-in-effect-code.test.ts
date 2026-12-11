import { ruleTester } from "../../../../test/rule-tester.ts"
import { noPromiseInEffectCode } from "./no-promise-in-effect-code.ts"

const imports = 'import { Effect } from "effect"\n'

ruleTester().run("no-promise-in-effect-code", noPromiseInEffectCode, {
  valid: [
    "export const load = async () => (await fetch(url)).json()\n",
    "await main()\n",
    `${imports}export const load = Effect.gen(function* () { return yield* loadUser })\n`,
    `${imports}export const load = Effect.tryPromise({ try: async (signal) => (await fetch(url, { signal })).json(), catch: (cause) => new LoadError({ cause }) })\n`,
    `${imports}export const load = Effect.tryPromise(() => fetch(url).then((response) => response.json()))\n`,
    `${imports}export const wait = Effect.promise(() => new Promise((resolve) => resolve(1)))\n`,
    `${imports}export const wait = Effect.promise(async () => { await ready })\n`,
    'import * as Fx from "effect/Effect"\nexport const load = Fx.tryPromise(async () => (await fetch(url)).json())\n',
    `${imports}class Promise { constructor(readonly value: number) {} }\nexport const box = new Promise(1)\n`,
    `${imports}export function* steps() { yield 1 }\n`,
  ],
  invalid: [
    {
      code: `${imports}export const load = async () => loadUser()\n`,
      errors: [{ messageId: "asyncFunction" }],
    },
    {
      code: `${imports}export async function load() { return 1 }\n`,
      errors: [{ messageId: "asyncFunction" }],
    },
    {
      code: `${imports}export class Repo { async load() { return 1 } }\n`,
      errors: [{ messageId: "asyncFunction" }],
    },
    {
      code: `${imports}await Effect.runPromise(program)\n`,
      errors: [{ messageId: "topLevelAwait" }],
    },
    {
      code: `${imports}for await (const chunk of stream) {}\n`,
      errors: [{ messageId: "topLevelAwait" }],
    },
    {
      code: `${imports}export const wait = () => new Promise((resolve) => setTimeout(resolve, 10))\n`,
      errors: [{ messageId: "newPromise" }],
    },
    {
      code: `${imports}export const load = () => fetch(url).then((response) => response.json())\n`,
      errors: [{ messageId: "promiseThen" }],
    },
    {
      code: `${imports}export const load = Effect.sync(() => async () => 1)\n`,
      errors: [{ messageId: "asyncFunction" }],
    },
    {
      code: 'import * as Fx from "effect/Effect"\nexport const load = Fx.sync(async () => 1)\n',
      errors: [{ messageId: "asyncFunction" }],
    },
  ],
})
