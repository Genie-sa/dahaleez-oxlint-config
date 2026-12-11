import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { staticMemberName, unwrapChain } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { reportArrayCandidates } from "../internal/array-receivers.ts"
import type { ArrayCandidate } from "../internal/array-receivers.ts"

export const noArraySort: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow `Array#sort`, which reorders in place; Effect's `Array.sort` and, with types, non-array receivers are allowed.",
    },
    schema: [],
    messages: {
      noArraySort:
        "Use `toSorted()`: `sort()` reorders the array in place, under every other holder of it.",
    },
  },
  createOnce(context) {
    const candidates: Array<ArrayCandidate> = []
    return {
      before() {
        candidates.length = 0
        return context.sourceCode.text.includes("sort")
      },
      CallExpression(node) {
        const callee = unwrapChain(node.callee)
        if (
          callee.type !== "MemberExpression" ||
          staticMemberName(callee) !== "sort" ||
          effectRef(context, callee) !== undefined
        ) {
          return
        }
        candidates.push({
          receiver: callee.object,
          report: () => {
            context.report({ node: callee.property, messageId: "noArraySort" })
          },
        })
      },
      "Program:exit"() {
        reportArrayCandidates(context, candidates)
      },
    }
  },
})
