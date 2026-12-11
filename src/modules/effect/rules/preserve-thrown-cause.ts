import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { isFunctionNode, propertyNamed } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { resolveConst } from "../internal/bindings.ts"
import { ignoresFirstParameter } from "../internal/references.ts"

const TRY_CONSTRUCTORS: ReadonlySet<string> = new Set(["try", "tryPromise"])

// why: destructuring keeps a field or two of the thrown value and drops the value itself, and with it the stack.
const destructuresFirstParameter = (
  params: ReadonlyArray<ESTree.Node>
): boolean => {
  const [first] = params
  const target = first?.type === "AssignmentPattern" ? first.left : first
  return target?.type === "ObjectPattern" || target?.type === "ArrayPattern"
}

export const preserveThrownCause: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require the `catch` mapper of `Effect.try` and `Effect.tryPromise` to keep the thrown value.",
    },
    schema: [],
    messages: {
      preserveThrownCause:
        "Keep the thrown value on the typed error: `catch: (cause) => new XError({ cause })`, so the original failure and its stack survive.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const [options] = node.arguments
        if (
          options === undefined ||
          !isEffectMember(context, node.callee, "Effect", TRY_CONSTRUCTORS)
        ) {
          return
        }
        const property = propertyNamed(resolveConst(context, options), "catch")
        if (property === undefined) {
          return
        }
        const mapper = resolveConst(context, property.value)
        if (
          isFunctionNode(mapper) &&
          (ignoresFirstParameter(context, mapper) ||
            destructuresFirstParameter(mapper.params))
        ) {
          context.report({
            node: property.value,
            messageId: "preserveThrownCause",
          })
        }
      },
    }
  },
})
