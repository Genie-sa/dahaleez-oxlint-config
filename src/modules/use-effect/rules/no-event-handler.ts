import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { visitEffects } from "../internal/effects.ts"

export const noEventHandler: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow using an effect to handle an event signaled by a prop or state flag.",
    },
    schema: [],
    messages: {
      avoidEventHandler:
        "Move this work into the event handler that updates {{name}}.",
      avoidPropHandler:
        "Handle this event in the parent that supplies {{name}}.",
    },
  },
  createOnce(context) {
    return visitEffects(context, (effect) => {
      if (effect.cleanup) {
        return
      }
      for (const { test, inputs } of effect.guards) {
        for (const name of inputs.states) {
          context.report({
            node: test,
            messageId: "avoidEventHandler",
            data: { name },
          })
        }
        for (const name of inputs.props) {
          context.report({
            node: test,
            messageId: "avoidPropHandler",
            data: { name },
          })
        }
      }
    })
  },
})
