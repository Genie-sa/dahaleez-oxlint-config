import { definePlugin } from "@oxlint/plugins"
import type { Plugin } from "@oxlint/plugins"

import type { RulesOf } from "../../lib/types.ts"
import { i18nManifest } from "./manifest.ts"
import { noBareAttrs } from "./rules/no-bare-attrs.ts"
import { noBareText } from "./rules/no-bare-text.ts"
import { noBareToast } from "./rules/no-bare-toast.ts"

const rules: RulesOf<typeof i18nManifest> = {
  "no-bare-attrs": noBareAttrs,
  "no-bare-text": noBareText,
  "no-bare-toast": noBareToast,
}

const plugin: Plugin = definePlugin({
  meta: { name: i18nManifest.name },
  rules,
})

export default plugin
