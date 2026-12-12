import { definePlugin } from "@oxlint/plugins"
import type { Plugin } from "@oxlint/plugins"

import type { RulesOf } from "../../lib/types.ts"
import { effectUiManifest } from "./manifest.ts"
import { nameTestHarnessesByKind } from "./rules/name-test-harnesses-by-kind.ts"
import { renderOptionalChildrenWithAnd } from "./rules/render-optional-children-with-and.ts"
import { separateUpdateHandlers } from "./rules/separate-update-handlers.ts"
import { useNullForAModelWithoutState } from "./rules/use-null-for-a-model-without-state.ts"

const rules: RulesOf<typeof effectUiManifest> = {
  "name-test-harnesses-by-kind": nameTestHarnessesByKind,
  "render-optional-children-with-and": renderOptionalChildrenWithAnd,
  "separate-update-handlers": separateUpdateHandlers,
  "use-null-for-a-model-without-state": useNullForAModelWithoutState,
}

const plugin: Plugin = definePlugin({
  meta: { name: effectUiManifest.name },
  rules,
})

export default plugin
