import { definePlugin } from "@oxlint/plugins"
import type { Plugin } from "@oxlint/plugins"

import type { RulesOf } from "../../lib/types.ts"
import { useEffectManifest } from "./manifest.ts"
import { noAdjustStateOnPropChange } from "./rules/no-adjust-state-on-prop-change.ts"
import { noChainStateUpdates } from "./rules/no-chain-state-updates.ts"
import { noDerivedState } from "./rules/no-derived-state.ts"
import { noEventHandler } from "./rules/no-event-handler.ts"
import { noExternalStoreSubscription } from "./rules/no-external-store-subscription.ts"
import { noInitializeState } from "./rules/no-initialize-state.ts"
import { noPassDataToParent } from "./rules/no-pass-data-to-parent.ts"
import { noPassLiveStateToParent } from "./rules/no-pass-live-state-to-parent.ts"
import { noResetAllStateOnPropChange } from "./rules/no-reset-all-state-on-prop-change.ts"

export const rules: RulesOf<typeof useEffectManifest> = {
  "no-adjust-state-on-prop-change": noAdjustStateOnPropChange,
  "no-chain-state-updates": noChainStateUpdates,
  "no-derived-state": noDerivedState,
  "no-event-handler": noEventHandler,
  "no-external-store-subscription": noExternalStoreSubscription,
  "no-initialize-state": noInitializeState,
  "no-pass-data-to-parent": noPassDataToParent,
  "no-pass-live-state-to-parent": noPassLiveStateToParent,
  "no-reset-all-state-on-prop-change": noResetAllStateOnPropChange,
}

const plugin: Plugin = definePlugin({
  meta: { name: useEffectManifest.name },
  rules,
})

export default plugin
