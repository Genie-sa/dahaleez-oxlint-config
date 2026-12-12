import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { visitEffects } from "../internal/effects.ts"

export const noChainStateUpdates: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: { description: "Disallow chaining state updates through effects." },
    schema: [],
    messages: {
      avoidChainingStateUpdates:
        "Update {{state}} alongside the state change that triggers this effect, or compute both values during render.",
    },
  },
  createOnce(context) {
    return visitEffects(context, (effect) => {
      if (effect.cleanup || (effect.deps?.states.size ?? 0) === 0) {
        return
      }
      for (const { node, state, inputs } of effect.updates) {
        if (inputs.states.size === 0) {
          context.report({
            node,
            messageId: "avoidChainingStateUpdates",
            data: { state: state.name },
          })
        }
      }
    })
  },
})
