import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { staticMemberName, unwrapChain } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { reportArrayCandidates } from "../internal/array-receivers.ts"
import type { ArrayCandidate } from "../internal/array-receivers.ts"

export const noArrayForEach: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow `Array#forEach`; Effect's `forEach` helpers and, with types, non-array receivers such as `Map` are allowed.",
    },
    schema: [],
    messages: {
      noArrayForEach:
        "Use `for…of` instead of `.forEach`: a loop can `break`, `await` and narrow.",
    },
  },
  createOnce(context) {
    const candidates: Array<ArrayCandidate> = []
    return {
      before() {
        candidates.length = 0
        return context.sourceCode.text.includes("forEach")
      },
      CallExpression(node) {
        const callee = unwrapChain(node.callee)
        if (
          callee.type !== "MemberExpression" ||
          staticMemberName(callee) !== "forEach" ||
          effectRef(context, callee) !== undefined
        ) {
          return
        }
        candidates.push({
          receiver: callee.object,
          report: () => {
            context.report({
              node: callee.property,
              messageId: "noArrayForEach",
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
