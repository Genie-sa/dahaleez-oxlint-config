import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { isReflectMember } from "../internal/reflect.ts"

export const noReflectApply: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `Reflect.apply`, which calls a function outside its typed signature.",
    },
    schema: [],
    messages: {
      reflectApply:
        "Call the function directly (`fn(...args)`, or `fn.call(thisArg, ...args)` when it needs a receiver) so its signature checks the arguments; put dynamic dispatch behind a named interface.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("Reflect")
      },
      MemberExpression(node) {
        if (isReflectMember(context, node, "apply")) {
          context.report({ node, messageId: "reflectApply" })
        }
      },
    }
  },
})
