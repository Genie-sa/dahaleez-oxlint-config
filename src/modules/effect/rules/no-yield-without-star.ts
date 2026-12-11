import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { nearestFunction } from "../../../lib/ast.ts"
import { isDrivenGenerator } from "../internal/effect-fn.ts"

export const noYieldWithoutStar: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require `yield*` inside generators driven by `Effect.gen`, `Effect.fn`, `Option.gen` and `Result.gen`.",
    },
    fixable: "code",
    schema: [],
    messages: {
      noYieldWithoutStar:
        "Write `yield*`: a plain `yield` hands the generator the value itself instead of running it and resuming with its result.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("effect"),
      YieldExpression: (node) => {
        const fn = nearestFunction(node)
        if (
          node.delegate ||
          fn === undefined ||
          !fn.generator ||
          !isDrivenGenerator(context, fn)
        ) {
          return
        }
        if (node.argument === null) {
          context.report({ node, messageId: "noYieldWithoutStar" })
          return
        }
        const start = node.range[0]
        context.report({
          node,
          messageId: "noYieldWithoutStar",
          fix: (fixer) => fixer.replaceTextRange([start, start + 5], "yield*"),
        })
      },
    }
  },
})
