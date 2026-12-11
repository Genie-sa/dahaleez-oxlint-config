import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { ancestors, isFunctionNode, nearestFunction } from "../../../lib/ast.ts"
import { isDrivenGenerator } from "../internal/effect-fn.ts"

/** A standalone binding may choose a branch lazily, e.g. `const x = ready ? yield* load : fallback`. */
const isInline = (node: ESTree.YieldExpression): boolean => {
  for (const parent of ancestors(node)) {
    if (isFunctionNode(parent)) {
      return false
    }
    switch (parent.type) {
      case "VariableDeclarator":
      case "AssignmentExpression":
      case "ExpressionStatement":
        return false
      case "ArrayExpression":
      case "ObjectExpression":
      case "CallExpression":
      case "NewExpression":
      case "TemplateLiteral":
        return true
      default:
        break
    }
  }
  return false
}

export const noInlineYield: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require a named binding for `yield*` inside a literal or call in an Effect, Option or Result generator.",
    },
    schema: [],
    messages: {
      bindYield:
        "Bind the result with `const value = yield* operation` before using it here. Keep conditional work inside its branch.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("effect"),
      YieldExpression(node) {
        if (!node.delegate || !isInline(node)) {
          return
        }
        const fn = nearestFunction(node)
        if (fn?.generator === true && isDrivenGenerator(context, fn)) {
          context.report({ node, messageId: "bindYield" })
        }
      },
    }
  },
})
