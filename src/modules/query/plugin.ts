import { definePlugin } from "@oxlint/plugins"
import type { Plugin } from "@oxlint/plugins"

import type { RulesOf } from "../../lib/types.ts"
import { queryManifest } from "./manifest.ts"
import { exhaustiveKey } from "./rules/exhaustive-key.ts"
import { forwardSignal } from "./rules/forward-signal.ts"
import { nextPageParamUndefined } from "./rules/next-page-param-undefined.ts"
import { noDeprecatedFilters } from "./rules/no-deprecated-filters.ts"
import { noFetchInQueryFn } from "./rules/no-fetch-in-query-fn.ts"
import { noInlineKeys } from "./rules/no-inline-keys.ts"
import { noOverriddenCallbacks } from "./rules/no-overridden-callbacks.ts"
import { noRestDestructuring } from "./rules/no-rest-destructuring.ts"
import { optimisticUpdateComplete } from "./rules/optimistic-update-complete.ts"
import { requireDestructuredHooks } from "./rules/require-destructured-hooks.ts"
import { stableQueryClient } from "./rules/stable-query-client.ts"

const rules: RulesOf<typeof queryManifest> = {
  "exhaustive-key": exhaustiveKey,
  "forward-signal": forwardSignal,
  "next-page-param-undefined": nextPageParamUndefined,
  "no-deprecated-filters": noDeprecatedFilters,
  "no-fetch-in-query-fn": noFetchInQueryFn,
  "no-inline-keys": noInlineKeys,
  "no-overridden-callbacks": noOverriddenCallbacks,
  "no-rest-destructuring": noRestDestructuring,
  "optimistic-update-complete": optimisticUpdateComplete,
  "require-destructured-hooks": requireDestructuredHooks,
  "stable-query-client": stableQueryClient,
}

const plugin: Plugin = definePlugin({
  meta: { name: queryManifest.name },
  rules,
})

export default plugin
