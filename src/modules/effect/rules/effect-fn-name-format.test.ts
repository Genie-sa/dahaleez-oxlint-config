import { ruleTester } from "../../../../test/rule-tester.ts"
import { effectFnNameFormat } from "./effect-fn-name-format.ts"

const filename = "packages/core/src/x.ts"
const service = `import { Context, Effect, Layer } from "effect"
class Repo extends Context.Service<Repo, { readonly find: () => Effect.Effect<void> }>()("app/Repo") {}
`

ruleTester("ts").run("effect-fn-name-format", effectFnNameFormat, {
  valid: [
    `import { Effect } from "effect"
     export const syncRepo = Effect.fn("syncRepo")(function* (id: string) { return id })`,
    `import { Context, Effect, Layer } from "effect"
     class Repo extends Context.Service<Repo, { readonly find: (id: string) => Effect.Effect<string> }>()("app/Repo") {
       static readonly layer = Layer.succeed(this, Repo.of({
         find: Effect.fn("Repo.find")(function* (id: string) { return id }),
       }))
     }`,
    `import { Context, Effect, Layer } from "effect"
     class Repo extends Context.Service<Repo, { readonly find: () => Effect.Effect<void> }>()("app/Repo") {
       static readonly layer = Layer.succeed(this, this.of({ find: Effect.fn("Repo.find")(function* () {}) }))
     }`,
    `import { Effect } from "effect"
     const helper = Effect.fnUntraced(function* (n: number) { return n })`,
    `${service}export const layer = Layer.effect(Repo, Effect.gen(function* () {
       const find = Effect.fn("Repo.find")(function* () {})
       return Repo.of({ find })
     }))`,
    `${service}export const layer = Layer.effect(Repo)(Effect.gen(function* () {
       const find = Effect.fn("Repo.find")(function* () {})
       return Repo.of({ find })
     }))`,
    `${service}export const layer = Layer.effect(Repo, Effect.gen(function* () {
       return { find: Effect.fn("Repo.find")(function* () {}) }
     }))`,
    `${service}export const layer = Layer.sync(Repo, () => ({ find: Effect.fn("Repo.find")(function* () {}) }))`,
    `${service}export const layer = Layer.succeed(Repo, { find: Effect.fn("Repo.find")(function* () {}) })`,
    {
      name: "a Context.Service class imported from another file keeps its prefix",
      code: `import { Effect, Layer } from "effect"
             import { Repo } from "./repo.ts"
             export const layer = Layer.succeed(Repo, Repo.of({ find: Effect.fn("Repo.find")(function* () {}) }))`,
    },
    {
      name: "a receiver of unknown kind accepts both the bare and the qualified name",
      code: `import { Effect } from "effect"
             export const build = (Repo: { of: (shape: object) => object }) => [
               Repo.of({ find: Effect.fn("find")(function* () {}) }),
               Repo.of({ find: Effect.fn("Repo.find")(function* () {}) }),
             ]`,
    },
    `const Effect = { fn: (f: unknown) => f }
     export const shadowed = Effect.fn(function* () {})`,
    `import * as E from "effect"
     export const loadUser = E.Effect.fn("loadUser")(function* () {})`,
    `import { fn } from "effect/Effect"
     export const loadUser = fn("loadUser")(function* () {})`,
    `import { Effect } from "effect"
     export const run = (id: string) => Effect.fn("loadRun")(function* () { return id })`,
    `import { Effect } from "effect"
     export const span = (name: string) => Effect.fn(\`step.\${name}\`)(function* () {})`,
  ].map((test) =>
    typeof test === "string" ? { code: test, filename } : { ...test, filename }
  ),
  invalid: [
    {
      code: `import { Effect } from "effect"
             export const syncRepo = Effect.fn(function* () {})`,
      output: `import { Effect } from "effect"
             export const syncRepo = Effect.fn("syncRepo")(function* () {})`,
      errors: [{ messageId: "missingName" }],
    },
    {
      code: `import { Effect as Fx } from "effect"
             export const syncRepo = Fx.fn("sync_repo")(function* () {})`,
      output: `import { Effect as Fx } from "effect"
             export const syncRepo = Fx.fn("syncRepo")(function* () {})`,
      errors: [{ messageId: "mismatch" }],
    },
    {
      code: `import { Context, Effect, Layer } from "effect"
             class Repo extends Context.Service<Repo, { readonly find: () => Effect.Effect<void> }>()("app/Repo") {
               static readonly layer = Layer.succeed(this, Repo.of({ find: Effect.fn("find")(function* () {}) }))
             }`,
      output: `import { Context, Effect, Layer } from "effect"
             class Repo extends Context.Service<Repo, { readonly find: () => Effect.Effect<void> }>()("app/Repo") {
               static readonly layer = Layer.succeed(this, Repo.of({ find: Effect.fn("Repo.find")(function* () {}) }))
             }`,
      errors: [{ messageId: "mismatch" }],
    },
    {
      code: `${service}export const layer = Layer.effect(Repo, Effect.gen(function* () {
               const find = Effect.fn("find")(function* () {})
               return Repo.of({ find })
             }))`,
      output: `${service}export const layer = Layer.effect(Repo, Effect.gen(function* () {
               const find = Effect.fn("Repo.find")(function* () {})
               return Repo.of({ find })
             }))`,
      errors: [{ messageId: "mismatch" }],
    },
    {
      code: `import { Context, Effect, Layer } from "effect"
             class Repo extends Context.Service<Repo, { readonly find: () => Effect.Effect<void> }>()("app/Repo") {
               static readonly layer = Layer.effect(this, Effect.gen(function* () {
                 const find = Effect.fn("find")(function* () {})
                 return Repo.of({ find })
               }))
             }`,
      output: `import { Context, Effect, Layer } from "effect"
             class Repo extends Context.Service<Repo, { readonly find: () => Effect.Effect<void> }>()("app/Repo") {
               static readonly layer = Layer.effect(this, Effect.gen(function* () {
                 const find = Effect.fn("Repo.find")(function* () {})
                 return Repo.of({ find })
               }))
             }`,
      errors: [{ messageId: "mismatch" }],
    },
    {
      code: `${service}export const layer = Layer.sync(Repo, () => { return { find: Effect.fn("find")(function* () {}) } })`,
      output: `${service}export const layer = Layer.sync(Repo, () => { return { find: Effect.fn("Repo.find")(function* () {}) } })`,
      errors: [{ messageId: "mismatch" }],
    },
    {
      name: "an imported service is fixed toward its prefix, not away from it",
      code: `import { Effect, Layer } from "effect"
             import { Repo } from "./repo.ts"
             export const layer = Layer.succeed(Repo, Repo.of({ find: Effect.fn("find")(function* () {}) }))`,
      output: `import { Effect, Layer } from "effect"
             import { Repo } from "./repo.ts"
             export const layer = Layer.succeed(Repo, Repo.of({ find: Effect.fn("Repo.find")(function* () {}) }))`,
      errors: [{ messageId: "mismatch" }],
    },
    {
      name: "a receiver of unknown kind reports a third name without a fix",
      code: `import { Effect } from "effect"
             export const build = (Repo: { of: (shape: object) => object }) =>
               Repo.of({ find: Effect.fn("lookup")(function* () {}) })`,
      errors: [{ messageId: "mismatch" }],
    },
    {
      name: "a receiver of unknown kind leaves an unnamed Effect.fn without a fix",
      code: `import { Effect } from "effect"
             export const build = (Repo: { of: (shape: object) => object }) =>
               Repo.of({ find: Effect.fn(function* () {}) })`,
      errors: [{ messageId: "missingName" }],
    },
    {
      code: `import { Effect } from "effect"
             export class Runner { readonly start = Effect.fn("go")(function* () {}) }`,
      output: `import { Effect } from "effect"
             export class Runner { readonly start = Effect.fn("start")(function* () {}) }`,
      errors: [{ messageId: "mismatch" }],
    },
    {
      code: `import { Effect } from "effect"
             class Repo { static readonly layer = 1 }
             export const helpers = Repo.of({ find: Effect.fn("Repo.find")(function* () {}) })`,
      output: `import { Effect } from "effect"
             class Repo { static readonly layer = 1 }
             export const helpers = Repo.of({ find: Effect.fn("find")(function* () {}) })`,
      errors: [{ messageId: "mismatch" }],
    },
    {
      code: `import { Effect } from "effect"
             export const run = (id: string) => Effect.fn(function* () { return id })`,
      errors: [{ messageId: "missingName" }],
    },
    {
      code: `import { Effect } from "effect"
             export const run = (id: string) => Effect.fn("load-run")(function* () { return id })`,
      errors: [{ messageId: "format" }],
    },
    {
      code: `import { Effect } from "effect"
             export const load_run = Effect.fn("load_run")(function* () {})`,
      errors: [{ messageId: "format" }],
    },
    {
      code: `import { Effect } from "effect"
             const n = "x"
             export const x = Effect.fn(n)(function* () {})`,
      errors: [{ messageId: "dynamicName" }],
    },
  ].map((test) => ({ ...test, filename })),
})
