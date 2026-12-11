import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { isReflectMember } from "../internal/reflect.ts"

export const noReflectGet: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `Reflect.get`, which reads a property outside the object's type.",
    },
    schema: [],
    messages: {
      reflectGet:
        "Read the property directly (`value.key`, `value[key]`) so its type follows; parse dynamic input into a named domain type before reading it.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("Reflect")
      },
      MemberExpression(node) {
        if (isReflectMember(context, node, "get")) {
          context.report({ node, messageId: "reflectGet" })
        }
      },
    }
  },
})
