import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { isFunctionNode, returnedExpression } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"

const FLAT_MAP = new Set(["flatMap"])

const isEmpty = (node: ESTree.Node): boolean =>
  node.type === "ArrayExpression" && node.elements.length === 0

const isSingleton = (node: ESTree.Node): boolean =>
  node.type === "ArrayExpression" &&
  node.elements.length === 1 &&
  node.elements[0] !== null &&
  node.elements[0]?.type !== "SpreadElement"

export const preferFilterMap: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Prefer explicit filtering to returning `[]` or a singleton from Effect's `Array.flatMap`.",
    },
    schema: [],
    messages: {
      filterMap:
        "Use `Array.filter` and, if the item changes, `Array.map`. Use `Array.filterMap` for a single computation that can fail.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("effect"),
      CallExpression(node) {
        const callback = node.arguments.at(-1)
        if (
          !isFunctionNode(callback) ||
          callback.async ||
          callback.generator ||
          callback.params.length > 1 ||
          !isEffectMember(context, node.callee, "Array", FLAT_MAP)
        ) {
          return
        }
        const result = returnedExpression(callback)
        if (result?.type !== "ConditionalExpression") {
          return
        }
        const { consequent, alternate } = result
        if (
          (isEmpty(consequent) && isSingleton(alternate)) ||
          (isEmpty(alternate) && isSingleton(consequent))
        ) {
          context.report({ node: result, messageId: "filterMap" })
        }
      },
    }
  },
})
