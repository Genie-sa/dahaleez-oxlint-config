import { defineManifest } from "../../lib/compose.ts"
import type { ModuleManifest } from "../../lib/types.ts"

export const effectUiManifest: ModuleManifest<
  | "name-test-harnesses-by-kind"
  | "render-optional-children-with-and"
  | "separate-update-handlers"
  | "use-null-for-a-model-without-state"
> = defineManifest({
  name: "@dahaleez/effect-ui",
  plugin: new URL("./plugin.js", import.meta.url).href,
  option: "ui",
  enabledWhen: "on via `effect()` for Effect UI APIs, unless `ui: false`",
  rules: {
    "name-test-harnesses-by-kind": {},
    "render-optional-children-with-and": {},
    "separate-update-handlers": {},
    "use-null-for-a-model-without-state": {},
  },
})
