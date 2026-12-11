import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import {
  hasOneTaggedSubject,
  importsEffect,
  tagComparison,
} from "../internal/tagged-control-flow.ts"
import type { TagComparison } from "../internal/tagged-control-flow.ts"

const tagComparisonsInOr = (
  node: ESTree.Node
): ReadonlyArray<TagComparison> | undefined => {
  if (node.type === "LogicalExpression" && node.operator === "||") {
    const left = tagComparisonsInOr(node.left)
    const right = tagComparisonsInOr(node.right)
    return left === undefined || right === undefined
      ? undefined
      : [...left, ...right]
  }
  const comparison = tagComparison(node)
  return comparison === undefined ? undefined : [comparison]
}

const isOr = (node: ESTree.Node): boolean =>
  node.type === "LogicalExpression" && node.operator === "||"

export const preferPredicateIsTagged: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require a `Predicate.isTagged` refinement in place of `||` chains of `_tag` comparisons on one value.",
    },
    schema: [],
    messages: {
      isTagged:
        'Name the check as a refinement: `const isKnown = Predicate.or(Predicate.isTagged("A"), Predicate.isTagged("B"))`, instead of chaining `_tag` comparisons.',
    },
  },
  createOnce(context) {
    let effectFile = false
    return {
      Program(node) {
        effectFile = importsEffect(node)
      },
      LogicalExpression(node) {
        if (!effectFile || !isOr(node) || isOr(node.parent)) {
          return
        }
        const comparisons = tagComparisonsInOr(node)
        if (comparisons !== undefined && hasOneTaggedSubject(comparisons)) {
          context.report({ node, messageId: "isTagged" })
        }
      },
    }
  },
})
