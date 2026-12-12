import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { visitEffects } from "../internal/effects.ts"

export const noPassLiveStateToParent: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow notifying a parent about local state through an effect.",
    },
    schema: [],
    messages: {
      avoidPassingLiveStateToParentInComponent:
        "Notify the parent when {{state}} changes in the event handler, or lift that state out of {{name}}.",
      avoidPassingLiveStateToParentInHook:
        "Return {{state}} from {{name}} so the caller can use it directly.",
    },
  },
  createOnce(context) {
    return visitEffects(context, (effect) => {
      for (const { node, inputs } of effect.notifications) {
        if (inputs.states.size > 0) {
          context.report({
            node,
            messageId: effect.owner.hook
              ? "avoidPassingLiveStateToParentInHook"
              : "avoidPassingLiveStateToParentInComponent",
            data: {
              state: [...inputs.states].join(", "),
              name: effect.owner.name,
            },
          })
        }
      }
    })
  },
})
