import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { ancestors, contains, isFunctionNode } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"

const MAKE = new Set(["make"])

/** Code that runs once per call or per instance: a function body, or an instance field's initializer. */
const runsPerCall = (node: ESTree.Node): boolean => {
  for (const ancestor of ancestors(node)) {
    if (isFunctionNode(ancestor)) {
      return true
    }
    if (
      ancestor.type === "PropertyDefinition" &&
      ancestor.value !== null &&
      contains(ancestor.value, node)
    ) {
      return !ancestor.static
    }
  }
  return false
}

export const noManagedRuntimePerCall: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `ManagedRuntime.make` inside a function or an instance field, where it builds a runtime per call.",
    },
    schema: [],
    messages: {
      noManagedRuntimePerCall:
        "Build the runtime once, at module scope or in the composition root, and pass it in: `ManagedRuntime.make` here rebuilds every layer on each call and leaks the runtime unless `dispose` is awaited.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          isEffectMember(context, node.callee, "ManagedRuntime", MAKE) &&
          runsPerCall(node)
        ) {
          context.report({ node, messageId: "noManagedRuntimePerCall" })
        }
      },
    }
  },
})
