import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { staticMemberName, unwrapChain } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { reportArrayCandidates } from "../internal/array-receivers.ts"
import type { ArrayCandidate } from "../internal/array-receivers.ts"

const CALLBACK_METHODS: ReadonlySet<string> = new Set([
  "every",
  "filter",
  "find",
  "findIndex",
  "findLast",
  "findLastIndex",
  "flatMap",
  "forEach",
  "map",
  "reduce",
  "reduceRight",
  "some",
])

/** `filter(Boolean)` is the idiomatic truthiness filter, and `Boolean` ignores the extra arguments. */
const isFunctionReference = (node: ESTree.Node): boolean =>
  node.type === "MemberExpression" ||
  (node.type === "Identifier" && node.name !== "Boolean")

export const noArrayCallbackReference: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Disallow passing a function reference to an array callback method, which also receives the index and the array (`["1", "2"].map(parseInt)`).',
    },
    schema: [],
    messages: {
      noArrayCallbackReference:
        'Pass an inline arrow (`(value) => f(value)`), not a function reference: array methods call it with the index and the array too, as in `["1", "2"].map(parseInt)`.',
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
        if (
          callee.type !== "MemberExpression" ||
          method === undefined ||
          !CALLBACK_METHODS.has(method)
        ) {
          return
        }
        const module = effectRef(context, callee)?.module
        // why: Effect's Array helpers pass the index like native methods; its other modules (`Option.filter`) do not.
        if (module !== undefined && module !== "Array") {
          return
        }
        const callback =
          module === undefined ? node.arguments[0] : node.arguments.at(-1)
        if (callback === undefined || !isFunctionReference(callback)) {
          return
        }
        candidates.push({
          receiver: module === undefined ? callee.object : undefined,
          report: () => {
            context.report({
              node: callback,
              messageId: "noArrayCallbackReference",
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
