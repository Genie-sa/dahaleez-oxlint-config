import { defineManifest } from "../../lib/compose.ts"
import type { ModuleManifest } from "../../lib/types.ts"

export const useEffectManifest: ModuleManifest<
  | "no-adjust-state-on-prop-change"
  | "no-chain-state-updates"
  | "no-derived-state"
  | "no-event-handler"
  | "no-external-store-subscription"
  | "no-initialize-state"
  | "no-pass-data-to-parent"
  | "no-pass-live-state-to-parent"
  | "no-reset-all-state-on-prop-change"
> = defineManifest({
  name: "@dahaleez/use-effect",
  plugin: new URL("./plugin.js", import.meta.url).href,
  enabledWhen: "always on via `react()`",
  rules: {
    "no-adjust-state-on-prop-change": {},
    "no-chain-state-updates": {},
    "no-derived-state": {},
    "no-event-handler": {},
    "no-external-store-subscription": {},
    "no-initialize-state": {},
    "no-pass-data-to-parent": {},
    "no-pass-live-state-to-parent": {},
    "no-reset-all-state-on-prop-change": {},
  },
})
