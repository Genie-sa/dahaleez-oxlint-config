import { definePlugin } from "@oxlint/plugins"
import type { Plugin } from "@oxlint/plugins"

import type { RulesOf } from "../../lib/types.ts"
import { vitestManifest } from "./manifest.ts"
import { noFixedWaitInTests } from "./rules/no-fixed-wait-in-tests.ts"
import { noFlakeMaskingTimeout } from "./rules/no-flake-masking-timeout.ts"
import { noFlakeMasking } from "./rules/no-flake-masking.ts"
import { noTestDoubles } from "./rules/no-test-doubles.ts"
import { noTestExports } from "./rules/no-test-exports.ts"
import { noUnsignaledPoll } from "./rules/no-unsignaled-poll.ts"

const rules: RulesOf<typeof vitestManifest> = {
  "no-fixed-wait-in-tests": noFixedWaitInTests,
  "no-flake-masking": noFlakeMasking,
  "no-flake-masking-timeout": noFlakeMaskingTimeout,
  "no-test-doubles": noTestDoubles,
  "no-test-exports": noTestExports,
  "no-unsignaled-poll": noUnsignaledPoll,
}

const plugin: Plugin = definePlugin({
  meta: { name: vitestManifest.name },
  rules,
})

export default plugin
