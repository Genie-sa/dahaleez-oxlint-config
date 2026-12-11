import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { unwrapExpression } from "../../../lib/ast.ts"

const isEmptyObject = (node: ESTree.Node): boolean => {
  const unwrapped = unwrapExpression(node)
  return (
    unwrapped.type === "ObjectExpression" && unwrapped.properties.length === 0
  )
}

export const noConditionalEmptyObjectSpread: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow spreading a conditional with an empty-object branch (`...(c ? {} : { a })`) to omit a field.",
    },
    schema: [],
    messages: {
      emptyBranch:
        "Build the object with the fields it always has, then add the optional field in an `if` when it is present, instead of spreading `{}` to leave it out.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("...")
      },
      SpreadElement(node) {
        if (node.parent.type !== "ObjectExpression") {
          return
        }
        const argument = unwrapExpression(node.argument)
        if (
          argument.type === "ConditionalExpression" &&
          (isEmptyObject(argument.consequent) ||
            isEmptyObject(argument.alternate))
        ) {
          context.report({ node, messageId: "emptyBranch" })
        }
      },
    }
  },
})
