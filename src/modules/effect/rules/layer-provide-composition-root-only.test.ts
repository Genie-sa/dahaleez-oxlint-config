import { ruleTester } from "../../../../test/rule-tester.ts"
import { layerProvideCompositionRootOnly } from "./layer-provide-composition-root-only.ts"

const filename = "packages/github/src/github-api.ts"
const layerProvide = [{ messageId: "layerProvide" }]

ruleTester("ts").run(
  "layer-provide-composition-root-only",
  layerProvideCompositionRootOnly,
  {
    valid: [
      `import { Context, Layer } from "effect"
       class GitHubApi extends Context.Service<GitHubApi, {}>()("acme/GitHubApi") {
         static readonly layer = Layer.succeed(this, GitHubApi.of({})).pipe(Layer.provide(HttpLayer))
       }`,
      `import { Context, Layer } from "effect"
       class GitHubApi extends Context.Service<GitHubApi, {}>()("acme/GitHubApi") {
         static readonly layer = (token: string) => Layer.succeed(this, GitHubApi.of({})).pipe(Layer.provide(Auth.layer(token)))
       }`,
      `import { Layer } from "effect"
       export const layerMemory = Layer.mergeAll(A.layerMemory, B.layerMemory).pipe(Layer.provide(Clock.layerMemory))`,
      `import { Layer } from "effect"
       export const layerTest = Repo.layer.pipe(Layer.provide(Db.layerTest))`,
      `import { Layer } from "effect"
       export const layer = Layer.provide(Repo.layer, Db.layer)`,
      `import { Layer } from "effect"
       export const layer = Repo.layer.pipe(Layer.provide(Db.layer), Layer.provideMerge(Http.layer)).pipe(Layer.orDie)`,
      `import { Layer, pipe } from "effect"
       export const layerMemory = pipe(Repo.layer, Layer.provide(Db.layerMemory))`,
      `import { Layer } from "effect"
       export const layer = Layer.provide(Db.layer)(Repo.layer)`,
      `import { Layer } from "effect"
       export const layer = Layer.mergeAll(Http.layer, Repo.layer.pipe(Layer.provide(Db.layer)))`,
      `import { Layer as L } from "effect"
       export const layer = Repo.layer.pipe(L.provide(Db.layer))`,
      {
        code: `import { Layer } from "effect"
               export const live = Repo.layer.pipe(Layer.provide(Db.layer))`,
        options: [{ bindings: ["live"] }],
      },
      `import { Effect, Layer } from "effect"
       export const program = Effect.provide(main, Repo.layer)`,
      `import { Layer } from "effect"
       export const merged = Layer.merge(Repo.layer, Db.layer)`,
      `const Layer = { provide: (a: unknown) => a }
       export const live = Layer.provide(Db)`,
      `import { Layer } from "effect"
       export const live = (Layer: { provide: (a: unknown) => unknown }) => Layer.provide(Db)`,
    ].map((test) =>
      typeof test === "string"
        ? { code: test, filename }
        : { ...test, filename }
    ),
    invalid: [
      `import { Layer } from "effect"
       export const live = Repo.layer.pipe(Layer.provide(Db.layer))`,
      `import { Layer } from "effect"
       export const layerLive = Repo.layer.pipe(Layer.provide(Db.layer))`,
      `import * as Fx from "effect"
       export const merged = Fx.Layer.provideMerge(Repo.layer, Db.layer)`,
      `import { provide } from "effect/Layer"
       export const live = Repo.layer.pipe(provide(Db.layer))`,
      `import { Layer, pipe } from "effect"
       export const live = pipe(Repo.layer, Layer.provide)`,
      `import { Layer } from "effect"
       export let layer = Layer.provide(Repo.layer, Db.layer)`,
      `import { Layer } from "effect"
       export const make = () => {
         const layer = Repo.layer.pipe(Layer.provide(Db.layer))
         return layer
       }`,
      `import { Layer } from "effect"
       class Repo { static readonly layer = Base.layer.pipe(Layer.provide(Db.layer)) }`,
      `import { Effect, Layer } from "effect"
       export const layer = Layer.effect(Repo, Effect.gen(function* () {
         const live = Db.layer.pipe(Layer.provide(Pool.layer))
         return yield* Layer.build(live)
       }))`,
      {
        code: `import { Layer } from "effect"
               export const layerTest = Repo.layer.pipe(Layer.provide(Db.layerTest))`,
        options: [{ bindings: ["layer"] }],
      },
    ].map((test) =>
      typeof test === "string"
        ? { code: test, filename, errors: layerProvide }
        : { ...test, filename, errors: layerProvide }
    ),
  }
)
