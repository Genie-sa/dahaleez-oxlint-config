import { expect, it } from "vitest"

import { findingsOf, lintProject } from "../oxlint.ts"

const config = `import { effect } from "dahaleez-oxlint-config/effect"
import { defineConfig } from "oxlint"

export default defineConfig({ extends: [effect()], env: effect().env })
`

const files = {
  "src/definition.ts": `import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

export const Panel = Html.component({
  name: "Panel",
  model: Schema.Struct({}),
  message: UiSchema.TaggedEnum({ Opened: {}, Closed: {} }),
})
`,
  "src/render.ts": `import { Panel } from "./definition.ts"

declare const visible: boolean

export const view = Panel.view((h) => h.div.children(visible ? "Panel" : null))

export const update = Panel.update({
  Opened: ($) => $.model,
  Closed: ($) => $.model,
})
`,
  "src/shared.ts": `import type { Component } from "effect/ui"

import { Panel } from "./definition.ts"

const label = (h: Component.Helper<typeof Panel>, ready: boolean) =>
  h.div.children(ready ? "Done" : null)

export const title = Panel.view((h) => label(h, true))
`,
  "src/harness.ts": `import { Effect } from "effect"
import { Story } from "effect/ui/testing"

import { Panel } from "./definition.ts"
import { update, view } from "./render.ts"

const App = Panel.make({ init: () => ({}), update, view })

export const program = Effect.gen(function* () {
  const result = yield* Story.make(App, {})

  return result
})
`,
}

it("checks Effect UI definitions across modules with tsrs", async () => {
  const diagnostics = await lintProject({ config, files })
  expect(findingsOf(diagnostics)).toStrictEqual([
    "src/definition.ts @dahaleez/effect-ui(use-null-for-a-model-without-state)",
    "src/harness.ts @dahaleez/effect-ui(name-test-harnesses-by-kind)",
    "src/render.ts @dahaleez/effect-ui(render-optional-children-with-and)",
    "src/render.ts @dahaleez/effect-ui(separate-update-handlers)",
    "src/shared.ts @dahaleez/effect-ui(render-optional-children-with-and)",
  ])
})

it("can disable the UI rules without disabling effect()", async () => {
  const diagnostics = await lintProject({
    config: config.replace("effect()", "effect({ ui: false })"),
    files: {
      ...files,
      "src/other.ts": `import { Effect } from "effect"

export const exit = Effect.orDie(Effect.fail("oops"))
`,
    },
  })
  expect(findingsOf(diagnostics)).toStrictEqual([
    "src/other.ts @dahaleez/effect(no-effect-ordie)",
  ])
})
