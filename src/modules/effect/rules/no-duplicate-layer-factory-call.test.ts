import { ruleTester } from "../../../../test/rule-tester.ts"
import { noDuplicateLayerFactoryCall } from "./no-duplicate-layer-factory-call.ts"

const filename = "packages/core/src/x.ts"

const factories = `import { Layer } from "effect"
const databaseLayer = () => Layer.empty
const cacheLayer = () => Layer.empty
const serviceLayer = () => Layer.empty`

ruleTester("ts").run(
  "no-duplicate-layer-factory-call",
  noDuplicateLayerFactoryCall,
  {
    valid: [
      `${factories}
       const configuredLayer = (_name: string) => Layer.empty
       export const configured = Layer.merge(configuredLayer("primary"), configuredLayer("replica"))`,
      `${factories}
       import { fresh as freshLayer } from "effect/Layer"
       export const intentionallyFresh = Layer.mergeAll(
         databaseLayer(),
         Layer.fresh(databaseLayer()),
         freshLayer(databaseLayer())
       )`,
      `${factories}
       export const separateGraphOne = Layer.merge(databaseLayer(), cacheLayer())
       export const separateGraphTwo = Layer.merge(databaseLayer(), serviceLayer())`,
      `${factories}
       const db = databaseLayer()
       export const shared = Layer.mergeAll(db, serviceLayer().pipe(Layer.provide(db)))`,
      `${factories}
       const factoryTable = { database: databaseLayer }
       export const memberFactories = Layer.merge(factoryTable.database(), factoryTable.database())`,
      `${factories}
       let mutableFactory = databaseLayer
       mutableFactory = cacheLayer
       export const mutableIdentity = Layer.merge(mutableFactory(), mutableFactory())`,
      `${factories}
       export const parameterIdentity = (factory: () => Layer.Layer<never>) => Layer.merge(factory(), factory())`,
      `${factories}
       const LayerLookalike = { merge: (...layers: ReadonlyArray<Layer.Layer<never>>) => layers }
       export const unrelatedComposer = LayerLookalike.merge(databaseLayer(), databaseLayer())`,
      `const Layer = { merge: (...layers: ReadonlyArray<unknown>) => layers }
       const databaseLayer = () => 1
       export const shadowed = Layer.merge(databaseLayer(), databaseLayer())`,
      `${factories}
       export const reused = Layer.mergeAll(databaseLayer(), cacheLayer(), serviceLayer())`,
    ].map((code) => ({ code, filename })),
    invalid: [
      {
        code: `${factories}
               export const duplicateInMerge = Layer.merge(databaseLayer(), databaseLayer())`,
        errors: [{ messageId: "duplicateFactoryCall" }],
      },
      {
        code: `${factories}
               export const duplicateInNestedGraph = Layer.mergeAll(
                 Layer.merge(cacheLayer(), databaseLayer()),
                 cacheLayer()
               )`,
        errors: [{ messageId: "duplicateFactoryCall", line: 7 }],
      },
      {
        code: `${factories}
               import { mergeAll as mergeAllLayers } from "effect/Layer"
               export const duplicateInNamedMergeAll = mergeAllLayers(serviceLayer(), serviceLayer())`,
        errors: [{ messageId: "duplicateFactoryCall" }],
      },
      {
        code: `${factories}
               import { provideMerge as provideAndRetain } from "effect/Layer"
               export const duplicateInProvideMerge = provideAndRetain(
                 Layer.merge(databaseLayer(), serviceLayer()),
                 databaseLayer()
               )`,
        errors: [{ messageId: "duplicateFactoryCall", line: 8 }],
      },
      {
        code: `${factories}
               export const duplicateInPipeline = databaseLayer().pipe(Layer.provide(databaseLayer()))`,
        errors: [{ messageId: "duplicateFactoryCall" }],
      },
      {
        code: `${factories}
               import { pipe } from "effect"
               export const duplicateInPipeFunction = pipe(databaseLayer(), Layer.provide(databaseLayer()))`,
        errors: [{ messageId: "duplicateFactoryCall" }],
      },
      {
        code: `${factories}
               export const curried = Layer.provide(databaseLayer())(databaseLayer())`,
        errors: [{ messageId: "duplicateFactoryCall" }],
      },
      {
        code: `${factories}
               const db = databaseLayer()
               export const heldAndCalled = Layer.merge(db, databaseLayer())`,
        errors: [{ messageId: "duplicateFactoryCall", line: 6 }],
      },
      {
        code: `${factories}
               const base = Layer.merge(databaseLayer(), cacheLayer())
               export const throughConst = Layer.merge(base, databaseLayer())`,
        errors: [{ messageId: "duplicateFactoryCall", line: 6 }],
      },
      {
        code: `${factories}
               const base = Layer.merge(databaseLayer(), databaseLayer())
               export const reportedOnce = Layer.merge(base, cacheLayer())`,
        errors: [{ messageId: "duplicateFactoryCall", line: 5 }],
      },
      {
        code: `import * as E from "effect"
               import { makeDatabaseLayer } from "./database.ts"
               export const imported = E.Layer.merge(makeDatabaseLayer(), makeDatabaseLayer(), makeDatabaseLayer())`,
        errors: [{ messageId: "duplicateFactoryCall" }],
      },
      {
        code: `import { Layer as L } from "effect"
               function databaseLayer() { return L.empty }
               export const aliased = L.mergeAll([databaseLayer(), databaseLayer()])`,
        errors: [{ messageId: "duplicateFactoryCall" }],
      },
    ].map((test) => ({ ...test, filename })),
  }
)
