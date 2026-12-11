import { definePlugin } from "@oxlint/plugins"
import type { Plugin } from "@oxlint/plugins"

import { bannedImportsRule } from "../../lib/banned-imports.ts"
import type { RulesOf } from "../../lib/types.ts"
import { reactManifest } from "./manifest.ts"
import { componentsTsxOnly } from "./rules/components-tsx-only.ts"
import { jsxNoForbiddenNesting } from "./rules/jsx-no-forbidden-nesting.ts"
import { noContextProvider } from "./rules/no-context-provider.ts"
import { noFetchInEffect } from "./rules/no-fetch-in-effect.ts"
import { noManualMemo } from "./rules/no-manual-memo.ts"
import { noSvgWithoutTitle } from "./rules/no-svg-without-title.ts"
import { noUncancelledAnimationFrame } from "./rules/no-uncancelled-animation-frame.ts"
import { noUnlabeledIconButton } from "./rules/no-unlabeled-icon-button.ts"
import { noUseNoMemo } from "./rules/no-use-no-memo.ts"
import { preferDesignSystem } from "./rules/prefer-design-system.ts"
import { preferUpdaterFunction } from "./rules/prefer-updater-function.ts"
import { requireEffectCleanup } from "./rules/require-effect-cleanup.ts"
import { requireEffectDependencies } from "./rules/require-effect-dependencies.ts"
import { requireEffectReason } from "./rules/require-effect-reason.ts"
import { requireImeSafeEnterHandler } from "./rules/require-ime-safe-enter-handler.ts"
import { validEffectCleanup } from "./rules/valid-effect-cleanup.ts"

export const rules: RulesOf<typeof reactManifest> = {
  "banned-imports": bannedImportsRule(
    "Disallow React APIs that React 19 removed or replaced: `forwardRef`, `useContext`, the legacy `react-dom` render and DOM-lookup functions, `react-dom/test-utils` and `react-test-renderer`."
  ),
  "components-tsx-only": componentsTsxOnly,
  "jsx-no-forbidden-nesting": jsxNoForbiddenNesting,
  "no-context-provider": noContextProvider,
  "no-fetch-in-effect": noFetchInEffect,
  "no-manual-memo": noManualMemo,
  "no-svg-without-title": noSvgWithoutTitle,
  "no-uncancelled-animation-frame": noUncancelledAnimationFrame,
  "no-unlabeled-icon-button": noUnlabeledIconButton,
  "no-use-no-memo": noUseNoMemo,
  "prefer-design-system": preferDesignSystem,
  "prefer-updater-function": preferUpdaterFunction,
  "require-effect-cleanup": requireEffectCleanup,
  "require-effect-dependencies": requireEffectDependencies,
  "require-effect-reason": requireEffectReason,
  "require-ime-safe-enter-handler": requireImeSafeEnterHandler,
  "valid-effect-cleanup": validEffectCleanup,
}

const plugin: Plugin = definePlugin({
  meta: { name: reactManifest.name },
  rules,
})

export default plugin
