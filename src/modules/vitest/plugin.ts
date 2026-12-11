import { definePlugin } from "@oxlint/plugins"
import type { Plugin } from "@oxlint/plugins"

import type { RulesOf } from "../../lib/types.ts"
import { vitestManifest } from "./manifest.ts"
import { noFixedWaitInTests } from "./rules/no-fixed-wait-in-tests.ts"
import { noTestExports } from "./rules/no-test-exports.ts"

const rules: RulesOf<typeof vitestManifest> = {
  "no-fixed-wait-in-tests": noFixedWaitInTests,
  "no-test-exports": noTestExports,
}

const plugin: Plugin = definePlugin({
  meta: { name: vitestManifest.name },
  rules,
})

export default plugin
