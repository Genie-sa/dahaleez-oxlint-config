import { ruleTester } from "../../../../test/rule-tester.ts"
import { noLayerFresh } from "./no-layer-fresh.ts"

const errors = [{ messageId: "noLayerFresh" }]

ruleTester().run("no-layer-fresh", noLayerFresh, {
  valid: [
    'import { Layer } from "effect"\nexport const AppLive = Layer.mergeAll(DatabaseLive, CacheLive)\n',
    "const Layer = { fresh: (value: unknown) => value }\nexport const Isolated = Layer.fresh(DatabaseLive)\n",
    'import { Layer } from "effect"\nexport class Pool { fresh() {} }\n',
  ],
  invalid: [
    'import { Layer } from "effect"\nexport const Isolated = Layer.fresh(DatabaseLive)\n',
    'import { Layer as L } from "effect"\nexport const Isolated = DatabaseLive.pipe(L.fresh)\n',
    'import * as E from "effect"\nexport const Isolated = E.Layer.fresh(DatabaseLive)\n',
    'import { fresh } from "effect/Layer"\nexport const Isolated = fresh(DatabaseLive)\n',
  ].map((code) => ({ code, errors })),
})
