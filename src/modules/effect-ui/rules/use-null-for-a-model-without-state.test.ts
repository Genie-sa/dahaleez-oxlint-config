import { ruleTester } from "../../../../test/rule-tester.ts"
import { useNullForAModelWithoutState } from "./use-null-for-a-model-without-state.ts"

const start =
  'import { Html } from "effect/ui/html"; import { Schema } from "effect"; '
const errors = [{ messageId: "emptyModel" }]

ruleTester().run(
  "use-null-for-a-model-without-state",
  useNullForAModelWithoutState,
  {
    valid: [
      `${start}Html.component({ model: Schema.Null })`,
      `${
        start
      }Html.component({ model: Schema.Struct({ count: Schema.Number }) })`,
      `${start}Html.component({ model: Schema.Struct({ ...fields }) })`,
      `${start}const config = { model: Schema.Struct({}) }`,
      `${
        start
      }function local(Html) { Html.component({ model: Schema.Struct({}) }) }`,
      `${
        start
      }function local(Schema) { Html.component({ model: Schema.Struct({}) }) }`,
    ],
    invalid: [
      { code: `${start}Html.component({ model: Schema.Struct({}) })`, errors },
      {
        code: 'import { Component as C } from "effect/ui"; import * as S from "effect/Schema"; const model = S.Struct({}); const opts = { model }; C.define(opts)',
        errors,
      },
      {
        code: 'import { component } from "effect/ui/html/Html"; import { Struct } from "effect/Schema"; component({ model: Struct({} as const) })',
        errors,
      },
    ],
  }
)
