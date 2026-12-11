import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { propertiesNamed, staticString } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { resolveConst } from "../internal/bindings.ts"

const UNBOUNDED_MODULES: ReadonlySet<string> = new Set([
  "Queue",
  "PubSub",
  "TxQueue",
  "TxPubSub",
])

export const requireBoundedCapacity: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Require a bounded capacity for Effect queues, hubs and stream buffers instead of `unbounded` or `capacity: "unbounded"`.',
    },
    schema: [],
    messages: {
      unboundedQueue:
        "Give this `{{module}}` a capacity: `{{module}}.bounded(n)`, `sliding(n)` or `dropping(n)`. When growth is bounded elsewhere, disable this line with a reason that names that bound.",
      unboundedOption:
        'Replace `capacity: "unbounded"` with a number. When growth is bounded elsewhere, disable this line with a reason that names that bound.',
    },
  },
  createOnce(context) {
    const unboundedCapacity = (
      argument: ESTree.Node
    ): ESTree.ObjectProperty | undefined => {
      const options = resolveConst(context, argument)
      return options.type === "ObjectExpression"
        ? propertiesNamed(options, "capacity").find((property) => {
            const value = resolveConst(context, property.value)
            return staticString(value) === "unbounded"
          })
        : undefined
    }

    return {
      CallExpression(node) {
        const callee = effectRef(context, node.callee)
        if (callee === undefined) {
          return
        }
        if (
          callee.member === "unbounded" &&
          UNBOUNDED_MODULES.has(callee.module)
        ) {
          context.report({
            node,
            messageId: "unboundedQueue",
            data: { module: callee.module },
          })
          return
        }
        for (const argument of node.arguments) {
          const property = unboundedCapacity(argument)
          if (property !== undefined) {
            context.report({
              node: argument.type === "ObjectExpression" ? property : argument,
              messageId: "unboundedOption",
            })
          }
        }
      },
    }
  },
})
