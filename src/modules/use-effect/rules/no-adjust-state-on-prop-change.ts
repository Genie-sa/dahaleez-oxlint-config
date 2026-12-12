import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { visitEffects } from "../internal/effects.ts"

export const noAdjustStateOnPropChange: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow adjusting state in an effect when a prop changes.",
    },
    schema: [],
    messages: {
      avoidAdjustingStateWhenAPropChanges:
        "Derive {{state}} during render or update it where {{props}} changes. Adjusting it in an effect causes a second render.",
    },
  },
  createOnce(context) {
    return visitEffects(context, (effect) => {
      const props = effect.deps?.props
      if (props === undefined || props.size === 0) {
        return
      }
      for (const { node, state, inputs } of effect.updates) {
        if (inputs.props.size === 0) {
          context.report({
            node,
            messageId: "avoidAdjustingStateWhenAPropChanges",
            data: { state: state.name, props: [...props].join(", ") },
          })
        }
      }
    })
  },
})
