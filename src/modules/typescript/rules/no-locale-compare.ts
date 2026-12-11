import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { memberName } from "../../../lib/ast.ts"

export const noLocaleCompare: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `localeCompare`, which orders by the host's locale and ICU data, so the same input sorts differently on another machine.",
    },
    schema: [],
    messages: {
      localeCompare:
        "Compare with a fixed order instead of `localeCompare`, which follows the host's locale and ICU data: `Order.String` (or `a < b ? -1 : 1`) for keys, an explicit `new Intl.Collator(locale)` for text a person reads.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("localeCompare")
      },
      MemberExpression(node) {
        if (memberName(node) === "localeCompare") {
          context.report({ node, messageId: "localeCompare" })
        }
      },
    }
  },
})
