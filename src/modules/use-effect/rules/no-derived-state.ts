import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { visitEffects } from "../internal/effects.ts"

export const noDerivedState: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow storing values derived from props or state in an effect.",
    },
    schema: [],
    messages: {
      avoidDerivedState:
        "Compute {{state}} from its inputs during render and remove the effect that copies it into state.",
    },
  },
  createOnce(context) {
    return visitEffects(context, (effect) => {
      if (effect.cleanup) {
        return
      }
      for (const { node, state, inputs } of effect.updates) {
        if (inputs.states.size > 0 || inputs.props.size > 0) {
          context.report({
            node,
            messageId: "avoidDerivedState",
            data: { state: state.name },
          })
        }
      }
    })
  },
})
