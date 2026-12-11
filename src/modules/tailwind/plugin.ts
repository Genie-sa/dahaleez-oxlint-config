import { definePlugin } from "@oxlint/plugins"
import type { Plugin } from "@oxlint/plugins"

import type { RulesOf } from "../../lib/types.ts"
import { tailwindManifest } from "./manifest.ts"
import { preferCn } from "./rules/prefer-cn.ts"
import { requireStaticClasses } from "./rules/require-static-classes.ts"
import { useLogicalClasses } from "./rules/use-logical-classes.ts"

const rules: RulesOf<typeof tailwindManifest> = {
  "prefer-cn": preferCn,
  "require-static-classes": requireStaticClasses,
  "use-logical-classes": useLogicalClasses,
}

const plugin: Plugin = definePlugin({
  meta: { name: tailwindManifest.name },
  rules,
})

export default plugin
