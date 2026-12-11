import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { staticMemberName, unwrapChain } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { reportArrayCandidates } from "../internal/array-receivers.ts"
import type { ArrayCandidate } from "../internal/array-receivers.ts"

const THIS_ARGUMENT_METHODS: ReadonlySet<string> = new Set([
  "every",
  "filter",
  "find",
  "findIndex",
  "findLast",
  "findLastIndex",
  "flatMap",
  "forEach",
  "map",
  "some",
])

export const noArrayMethodThisArgument: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow the `thisArg` argument of array callback methods; Effect's data-first helpers, whose second argument is the callback, are allowed.",
    },
    schema: [],
    messages: {
      noArrayMethodThisArgument:
        "Drop the `thisArg` and bind in the callback instead: an inline arrow says what `this` is where it is used.",
    },
  },
  createOnce(context) {
    const candidates: Array<ArrayCandidate> = []
    return {
      before() {
        candidates.length = 0
      },
      CallExpression(node) {
        const callee = unwrapChain(node.callee)
        const method = staticMemberName(callee)
        const [, thisArgument, ...rest] = node.arguments
        if (
          callee.type !== "MemberExpression" ||
          method === undefined ||
          !THIS_ARGUMENT_METHODS.has(method) ||
          thisArgument === undefined ||
          rest.length > 0 ||
          effectRef(context, callee) !== undefined
        ) {
          return
        }
        candidates.push({
          receiver: callee.object,
          report: () => {
            context.report({
              node: thisArgument,
              messageId: "noArrayMethodThisArgument",
            })
          },
        })
      },
      "Program:exit"() {
        reportArrayCandidates(context, candidates)
      },
    }
  },
})
