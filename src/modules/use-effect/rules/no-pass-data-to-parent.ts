import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { visitEffects } from "../internal/effects.ts"

export const noPassDataToParent: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow passing data obtained by a component or hook to its parent in an effect.",
    },
    schema: [],
    messages: {
      avoidPassingDataToParentInComponent:
        "Load {{data}} in the parent and pass it down to {{name}} as a prop.",
      avoidPassingDataToParentInHook:
        "Return {{data}} from {{name}} so its caller can read it directly.",
    },
  },
  createOnce(context) {
    return visitEffects(context, (effect) => {
      if (effect.cleanup) {
        return
      }
      for (const { node, inputs } of effect.notifications) {
        if (inputs.data.size > 0 && inputs.states.size === 0) {
          context.report({
            node,
            messageId: effect.owner.hook
              ? "avoidPassingDataToParentInHook"
              : "avoidPassingDataToParentInComponent",
            data: {
              data: [...inputs.data].join(", "),
              name: effect.owner.name,
            },
          })
        }
      }
    })
  },
})
