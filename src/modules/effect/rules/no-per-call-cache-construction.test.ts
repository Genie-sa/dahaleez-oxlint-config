import { ruleTester } from "../../../../test/rule-tester.ts"
import { noPerCallCacheConstruction } from "./no-per-call-cache-construction.ts"

const filename = "packages/core/src/x.ts"

ruleTester("ts").run(
  "no-per-call-cache-construction",
  noPerCallCacheConstruction,
  {
    valid: [
      `import { Cache, Effect, Layer } from "effect"
       export const layer = Layer.effect(Repos, Effect.gen(function* () {
         const cache = yield* Cache.make({ capacity: 500, timeToLive: "5 minutes", lookup: loadRepo })
         return Repos.of({ get: Effect.fn("Repos.get")(function* (id: string) { return yield* Cache.get(cache, id) }) })
       }))`,
      `import { Effect } from "effect"
       export const config = Effect.cached(loadConfig)`,
      `import { Effect, Layer } from "effect"
       export const layer = Layer.effect(Token, Effect.gen(function* () {
         const token = yield* Effect.cachedWithTTL(fetchToken, "50 minutes")
         return Token.of({ get: () => token })
       }))`,
      `import { Cache, Effect, Layer } from "effect"
       export const layer = Layer.effect(Repos, Effect.gen(function* () {
         const cache = yield* load.pipe(Effect.flatMap(() => Cache.make({ capacity: 1, lookup })))
         return Repos.of({ cache })
       }))`,
      `import * as Effect from "effect/Effect"
       export const layer = Effect.gen(function* () { return yield* Effect.cached(load) })`,
      `import { Cache } from "effect"
       export const makeRepoCache = (lookup: (id: string) => unknown) => Cache.make({ capacity: 100, lookup })`,
      `import { Cache, Effect } from "effect"
       export const makeRepoCache = (lookup: (id: string) => unknown) => Effect.gen(function* () { return yield* Cache.make({ capacity: 100, lookup }) })`,
      `const Effect = { fn: (f: unknown) => f, cached: (f: unknown) => f }
       export const shadowed = Effect.fn(function* () { return Effect.cached(load) })`,
    ].map((code) => ({ code, filename })),
    invalid: [
      `import { Cache, Effect } from "effect"
       export const get = Effect.fn("get")(function* (id: string) {
         const cache = yield* Cache.make({ capacity: 100, lookup: loadRepo })
         return yield* Cache.get(cache, id)
       })`,
      `import { Effect } from "effect"
       export const make = Repos.of({ token: () => Effect.cachedWithTTL(fetchToken, "1 minute") })`,
      `import { Effect, ScopedCache } from "effect"
       export const open = Effect.fnUntraced(function* () { return yield* ScopedCache.make({ capacity: 1, lookup }) })`,
      `import { Effect, RcMap } from "effect"
       export const open = Effect.fn("open")(function* () { return yield* RcMap.make({ lookup }) })`,
      `import * as Effect from "effect/Effect"
       export const run = Effect.fnUntraced(function* () { return yield* Effect.cached(load) })`,
      `import { Effect as Fx } from "effect"
       export const run = Fx.fn("run")(function* () { return yield* Fx.cachedInvalidateWithTTL(load, "1 hour") })`,
      `import * as E from "effect"
       export const run = E.Effect.fn("run")(function* () { const read = () => E.Cache.makeWith({ lookup, timeToLive: () => "1 minute" }); return yield* read() })`,
      `import { makeWith } from "effect/Cache"
       export const repos = { make() { return makeWith({ lookup, timeToLive: () => "1 minute" }) } }`,
      `import { Cache, Effect } from "effect"
       export const repos = Repos.of({ get: (id: string) => Effect.gen(function* () {
         const cache = yield* Cache.make({ capacity: 1, lookup })
         return yield* Cache.get(cache, id)
       }) })`,
      `import { Effect } from "effect"
       export const tokens = Tokens.of({ get() { return Effect.gen(function* () { return yield* Effect.cached(load) }) } })`,
      `import { Cache, Effect, Layer } from "effect"
       export const layer = Layer.effect(Repos, Effect.gen(function* () {
         const cacheFor = (lookup: Lookup) => Cache.make({ capacity: 1, lookup })
         return Repos.of({ cacheFor })
       }))`,
    ].map((code) => ({ code, filename, errors: [{ messageId: "perCall" }] })),
  }
)
