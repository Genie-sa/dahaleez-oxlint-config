import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { memberName } from "../../../lib/ast.ts"
import { isKnownArray } from "../../../lib/known-arrays.ts"
import { importsEffect } from "../internal/globals.ts"

const isZero = (node: ESTree.Node): boolean =>
  node.type === "Literal" && node.value === 0

const arrayGuard = (node: ESTree.BinaryExpression): string | undefined => {
  const { operator, left, right } = node
  if (operator === "===" || operator === "==") {
    return "isReadonlyArrayEmpty"
  }
  if (
    operator === "!=" ||
    operator === "!==" ||
    (operator === ">" && isZero(right)) ||
    (operator === "<" && isZero(left))
  ) {
    return "isReadonlyArrayNonEmpty"
  }
  return undefined
}

export const preferArrayGuards: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Prefer Effect's array guards to zero-length comparisons on known arrays in Effect files.",
    },
    schema: [],
    messages: {
      arrayGuard:
        "Use `Array.{{guard}}(items)` from `effect` so the check narrows the array type.",
    },
  },
  createOnce(context) {
    let effectFile = false
    return {
      before: () => context.sourceCode.text.includes("length"),
      Program() {
        effectFile = importsEffect(context)
      },
      BinaryExpression(node) {
        if (!effectFile || (!isZero(node.left) && !isZero(node.right))) {
          return
        }
        const length = isZero(node.left) ? node.right : node.left
        if (
          length.type !== "MemberExpression" ||
          length.optional ||
          memberName(length) !== "length"
        ) {
          return
        }
        const guard = arrayGuard(node)
        if (guard !== undefined && isKnownArray(context, length.object)) {
          context.report({ node, messageId: "arrayGuard", data: { guard } })
        }
      },
    }
  },
})
