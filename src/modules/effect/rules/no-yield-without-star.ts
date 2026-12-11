import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { nearestFunction } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { effectGenerator } from "../internal/effect-fn.ts"

const GEN = new Set(["gen"])

/** The generator a `.gen` of `Effect`, `Option` or `Result` drives, all of which take values only through `yield*`. */
const isDrivenGenerator = (context: Context, fn: ESTree.Node): boolean => {
  const call = fn.parent
  if (call?.type !== "CallExpression") {
    return false
  }
  return (
    effectGenerator(context, call) === fn ||
    (call.arguments.at(-1) === fn &&
      (isEffectMember(context, call.callee, "Option", GEN) ||
        isEffectMember(context, call.callee, "Result", GEN)))
  )
}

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
