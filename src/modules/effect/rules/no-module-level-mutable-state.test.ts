import { ruleTester } from "../../../../test/rule-tester.ts"
import { noModuleLevelMutableState } from "./no-module-level-mutable-state.ts"

const filename = "packages/core/src/x.ts"
const imports = 'import { Effect } from "effect"\n'

ruleTester("ts").run(
  "no-module-level-mutable-state",
  noModuleLevelMutableState,
  {
    valid: [
      ...[
        `const LIMITS = new Map([["free", 10]])
export const limitFor = (plan: string) => LIMITS.get(plan)`,
        `import { Layer, Ref } from "effect"
export const layer = Layer.effect(Counter, Effect.gen(function* () { const ref = yield* Ref.make(0); return Counter.of({ ref }) }))`,
        "export const DEFAULTS = { attempts: 3 } as const",
        "let retries = 3\nexport const attempts = () => retries",
        `const REGISTRY = new Map<string, number>()
REGISTRY.set("free", 10)
export const limitFor = (plan: string) => REGISTRY.get(plan)`,
        `export function count(items: readonly string[]) {
  let total = 0
  const seen = new Set<string>()
  for (const item of items) { seen.add(item); total = seen.size }
  return total
}`,
        `const cache = new Map<string, number>()
export const remember = (cache: Map<string, number>, k: string) => { cache.set(k, 1) }`,
        `const client = makeClient()
export const withClient = (client: Client) => { client = wrap(client); return client }`,
        `const api = { set: (k: string) => k }
export const call = (k: string) => api.set(k)`,
        `class Map<K, V> { set(_k: K, _v: V) {} }
const lookalike = new Map<string, number>()
export const remember = (k: string) => { lookalike.set(k, 1) }`,
        `const ITEMS = [3, 1, 2]
export const sorted = () => ITEMS.toSorted()`,
      ].map((code) => `${imports}${code}`),
      "let client: Client | undefined\nexport const getClient = () => (client ??= makeClient())",
    ].map((code) => ({ code, filename })),
    invalid: [
      {
        code: `const registry = {} as Record<string, number>
export const register = (k: string) => { registry[k] = 1 }`,
        errors: [{ messageId: "moduleMutation", data: { kind: "object" } }],
      },
      {
        code: `let client: Client | undefined
export const getClient = () => (client ??= makeClient())`,
        errors: [
          { messageId: "moduleLet", data: { binding: "let" } },
          { messageId: "lazySingleton" },
        ],
      },
      {
        code: `const cache = new Map<string, number>()
export const remember = (k: string, v: number) => { cache.set(k, v) }`,
        errors: [{ messageId: "moduleMutation", data: { kind: "Map" } }],
      },
      {
        code: `var started = false
export function start() { started = true }`,
        errors: [
          { messageId: "moduleLet", data: { binding: "var" } },
          { messageId: "moduleReassignment" },
        ],
      },
      {
        code: `let count = 0
export const bump = () => { count += 1; count++ }`,
        errors: [
          { messageId: "moduleLet" },
          { messageId: "moduleReassignment" },
          { messageId: "moduleReassignment" },
        ],
      },
      {
        code: `let config = defaults
if (override) config = override
export const read = () => config`,
        errors: [{ messageId: "moduleLet" }],
      },
      {
        code: `export const state = { count: 0 }
export const bump = () => { state.count = 1 }`,
        errors: [{ messageId: "moduleMutation", data: { kind: "object" } }],
      },
      {
        code: `const state = { totals: { all: 0 }, items: [] as string[] }
export const add = (item: string) => { state.items.push(item); state.totals.all++ }`,
        errors: [{ messageId: "moduleMutation", data: { kind: "object" } }],
      },
      {
        code: `const settings = Object.create(null)
export const configure = (next: object) => { Object.assign(settings, next) }`,
        errors: [{ messageId: "moduleMutation", data: { kind: "object" } }],
      },
      {
        code: `const queue: string[] = []
export function enqueue(item: string) { queue.push(item) }`,
        errors: [{ messageId: "moduleMutation", data: { kind: "array" } }],
      },
      {
        code: `const ranked = Array.from(load())
export const rank = () => ranked.sort()`,
        errors: [{ messageId: "moduleMutation", data: { kind: "array" } }],
      },
      {
        code: `const seen = new Set<string>()
export class Tracker { track(id: string) { seen.add(id) } }`,
        errors: [{ messageId: "moduleMutation", data: { kind: "Set" } }],
      },
    ]
      .map((test) => ({ ...test, code: `${imports}${test.code}` }))
      .concat({
        code: `import * as Fx from "effect/Effect"
const listeners: Array<() => void> = []
export const listen = (f: () => void) => { listeners.push(f) }`,
        errors: [{ messageId: "moduleMutation", data: { kind: "array" } }],
      })
      .map((test) => ({ ...test, filename })),
  }
)
