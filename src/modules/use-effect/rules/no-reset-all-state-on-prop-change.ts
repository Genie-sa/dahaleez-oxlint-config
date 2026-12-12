import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { unwrapChain } from "../../../lib/ast.ts"
import { isGlobalNamed, variableOf } from "../../../lib/scope.ts"
import { visitEffects } from "../internal/effects.ts"

const sameValue = (
  context: Context,
  left: ESTree.Argument | undefined,
  right: ESTree.Argument | undefined
): boolean => {
  if (left === undefined || isGlobalNamed(context, left, "undefined")) {
    return right === undefined || isGlobalNamed(context, right, "undefined")
  }
  if (right === undefined) {
    return false
  }
  const initial = unwrapChain(left)
  const next = unwrapChain(right)
  if (initial.type === "Identifier" && next.type === "Identifier") {
    return (
      initial.name === next.name &&
      variableOf(context, initial) === variableOf(context, next)
    )
  }
  if (initial.type === "Literal" && next.type === "Literal") {
    return initial.value === next.value
  }
  return (
    context.sourceCode.getText(initial) === context.sourceCode.getText(next)
  )
}

export const noResetAllStateOnPropChange: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow resetting all component state in an effect when a prop changes.",
    },
    schema: [],
    messages: {
      avoidResettingAllStateWhenAPropChanges:
        "If {{prop}} identifies a new instance, pass it as the component's key so React resets the whole subtree.",
    },
  },
  createOnce(context) {
    return visitEffects(context, (effect) => {
      const [prop] = effect.deps?.props ?? []
      if (
        effect.owner.hook ||
        prop === undefined ||
        effect.updates.length === 0 ||
        effect.updates.length !== effect.owner.states.length
      ) {
        return
      }
      const reset = new Set(effect.updates.map((update) => update.state))
      if (
        reset.size === effect.owner.states.length &&
        effect.updates.every(({ node, state }) =>
          sameValue(context, state.initial, node.arguments[0])
        )
      ) {
        context.report({
          node: effect.node,
          messageId: "avoidResettingAllStateWhenAPropChanges",
          data: { prop },
        })
      }
    })
  },
})
