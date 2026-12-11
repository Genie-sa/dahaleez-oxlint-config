import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { referencedEffectMember } from "../internal/references.ts"

/** Tests and composition roots may build fresh instances; the entry turns the rule off there. */
export const noLayerFresh: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow `Layer.fresh`, which builds a second instance of a layer the graph would otherwise share.",
    },
    schema: [],
    messages: {
      noLayerFresh:
        "Share the layer by reference instead of `Layer.fresh`; only tests and the composition root build fresh instances.",
    },
  },
  createOnce(context) {
    const check = (node: ESTree.Node): void => {
      const ref = referencedEffectMember(context, node)
      if (ref?.module === "Layer" && ref.member === "fresh") {
        context.report({ node, messageId: "noLayerFresh" })
      }
    }
    return {
      before: () => context.sourceCode.text.includes("effect"),
      Identifier: check,
      MemberExpression: check,
    }
  },
})
