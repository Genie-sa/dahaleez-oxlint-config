import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { resolveConst } from "../internal/bindings.ts"
import { isEffectFnCall } from "../internal/effect-fn.ts"
import { isPipeMethodCall } from "../internal/layers-pipe.ts"

export const noEffectFnPipe: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `.pipe` on a function built by `Effect.fn`; pass the transforms as extra `Effect.fn` arguments.",
    },
    hasSuggestions: true,
    schema: [],
    messages: {
      fnPipe:
        'Pass transforms as extra `Effect.fn` arguments (`Effect.fn("name")(body, Effect.retry(…))`) instead of `.pipe` on the function.',
      moveIntoFn: "Move the `.pipe` arguments into the `Effect.fn` call.",
    },
  },
  createOnce(context) {
    const fnCallOf = (node: ESTree.Node): ESTree.CallExpression | undefined => {
      const call = resolveConst(context, node)
      return call.type === "CallExpression" && isEffectFnCall(context, call)
        ? call
        : undefined
    }
    return {
      before() {
        return context.sourceCode.text.includes("fn")
      },
      CallExpression(node) {
        if (!isPipeMethodCall(node)) {
          return
        }
        const fnCall = fnCallOf(node.callee.object)
        if (fnCall === undefined) {
          return
        }
        // why: a bound function may have other callers, so only an inline `Effect.fn` call is rewritten.
        const movable =
          node.callee.object === fnCall &&
          node.arguments.every((argument) => argument.type !== "SpreadElement")
        context.report({
          node,
          messageId: "fnPipe",
          suggest: movable
            ? [
                {
                  messageId: "moveIntoFn",
                  fix: (fixer) =>
                    fixer.replaceText(
                      node,
                      `${context.sourceCode.getText(fnCall.callee)}(${[
                        ...fnCall.arguments,
                        ...node.arguments,
                      ]
                        .map((argument) => context.sourceCode.getText(argument))
                        .join(", ")})`
                    ),
                },
              ]
            : [],
        })
      },
    }
  },
})
