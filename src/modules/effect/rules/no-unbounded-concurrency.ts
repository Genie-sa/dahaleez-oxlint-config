import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { propertiesNamed, staticString } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { resolveConst } from "../internal/bindings.ts"

const isUnboundedOptions = (
  context: Context,
  argument: ESTree.Node
): boolean => {
  const options = resolveConst(context, argument)
  return (
    options.type === "ObjectExpression" &&
    propertiesNamed(options, "concurrency").some(
      (property) =>
        staticString(resolveConst(context, property.value)) === "unbounded"
    )
  )
}

/** A literal array or record with no spread: its size is fixed where it is written. */
const isFixedSizeCollection = (
  context: Context,
  argument: ESTree.Node
): boolean => {
  const collection = resolveConst(context, argument)
  if (collection.type === "ArrayExpression") {
    return collection.elements.every(
      (element) => element?.type !== "SpreadElement"
    )
  }
  return (
    collection.type === "ObjectExpression" &&
    collection.properties.every((property) => property.type === "Property")
  )
}

export const noUnboundedConcurrency: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Disallow `concurrency: "unbounded"` on an Effect API call over a collection that can grow.',
    },
    schema: [],
    messages: {
      unboundedConcurrency:
        'Bound the concurrency over a collection that can grow: `{ concurrency: n }`, not `concurrency: "unbounded"`. When the size is bounded elsewhere, disable this line with a reason that names that bound.',
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (effectRef(context, node.callee) === undefined) {
          return
        }
        const options = node.arguments.find((argument) =>
          isUnboundedOptions(context, argument)
        )
        const [collection] = node.arguments
        if (
          options === undefined ||
          (collection !== undefined &&
            collection !== options &&
            isFixedSizeCollection(context, collection))
        ) {
          return
        }
        // why: reporting the call keeps a disable directive above the call, whatever shape the options take.
        context.report({ node, messageId: "unboundedConcurrency" })
      },
    }
  },
})
