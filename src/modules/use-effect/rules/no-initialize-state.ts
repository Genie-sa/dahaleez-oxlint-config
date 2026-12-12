import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { visitEffects } from "../internal/effects.ts"

export const noInitializeState: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow initializing state in an effect that only runs on mount.",
    },
    schema: [],
    messages: {
      avoidInitializingState:
        "Initialize {{state}} in useState, using a lazy initializer for expensive work. For hydration differences, use useSyncExternalStore.",
    },
  },
  createOnce(context) {
    return visitEffects(context, (effect) => {
      if (!effect.mount) {
        return
      }
      for (const { node, state } of effect.updates) {
        if (!effect.subscriptions.has(state)) {
          context.report({
            node,
            messageId: "avoidInitializingState",
            data: { state: state.name },
          })
        }
      }
    })
  },
})
