import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { unwrapExpression } from "../../../lib/ast.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"
import { calledHook, EFFECT_HOOKS } from "../internal/react-imports.ts"

/** `undefined` passed as the array still means "no dependencies": the effect reruns after every render. */
const isMissing = (
  context: Context,
  argument: ESTree.Node | undefined
): boolean => {
  if (argument === undefined) {
    return true
  }
  const unwrapped = unwrapExpression(argument)
  return (
    isGlobalNamed(context, unwrapped, "undefined") ||
    (unwrapped.type === "UnaryExpression" && unwrapped.operator === "void")
  )
}

export const requireEffectDependencies: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require a dependency array on `useEffect`, `useLayoutEffect` and `useInsertionEffect`, which otherwise rerun after every render.",
    },
    schema: [],
    messages: {
      missingDependencies:
        "Pass `{{hook}}` its dependency array as the second argument: without one it reruns after every render. Use `[]` to run once on mount.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("Effect")
      },
      CallExpression(node) {
        const hook = calledHook(context, node, EFFECT_HOOKS)
        if (
          hook === undefined ||
          node.arguments.some(
            (argument) => argument.type === "SpreadElement"
          ) ||
          !isMissing(context, node.arguments[1])
        ) {
          return
        }
        context.report({
          node,
          messageId: "missingDependencies",
          data: { hook },
        })
      },
    }
  },
})
