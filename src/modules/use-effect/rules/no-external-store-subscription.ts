import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { visitEffects } from "../internal/effects.ts"

export const noExternalStoreSubscription: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow copying an external store subscription into React state in an effect.",
    },
    schema: [],
    messages: {
      avoidExternalStoreSubscription:
        "Read {{state}} with useSyncExternalStore. Pass the store's subscribe and getSnapshot functions so React can keep the snapshot in sync.",
    },
  },
  createOnce(context) {
    return visitEffects(context, (effect) => {
      for (const [state, node] of effect.subscriptions) {
        context.report({
          node,
          messageId: "avoidExternalStoreSubscription",
          data: { state: state.name },
        })
      }
    })
  },
})
