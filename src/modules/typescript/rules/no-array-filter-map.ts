import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { isKnownArray, methodCall } from "../../../lib/known-arrays.ts"

/** The pass that, run right before `outer`, makes a two-pass pipeline. */
const PAIRED: ReadonlyMap<string, string> = new Map([
  ["map", "filter"],
  ["filter", "map"],
])

export const noArrayFilterMap: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow an array `filter` and `map` run back to back, which walks the array twice and allocates an intermediate array.",
    },
    schema: [],
    messages: {
      arrayFilterMap:
        "Replace `.{{first}}(…).{{second}}(…)` with one pass: `flatMap` (return `[]` to drop an item), or iterator helpers `.values().{{first}}(…).{{second}}(…).toArray()`. Keep each callback's order and index arguments.",
    },
  },
  createOnce(context) {
    return {
      before() {
        const text = context.sourceCode.text
        return text.includes("filter") && text.includes("map")
      },
      CallExpression(node) {
        const outer = methodCall(node)
        const expected =
          outer === undefined ? undefined : PAIRED.get(outer.name)
        if (outer === undefined || expected === undefined) {
          return
        }
        const inner = methodCall(outer.receiver)
        if (
          inner === undefined ||
          inner.name !== expected ||
          !isKnownArray(context, inner.receiver)
        ) {
          return
        }
        context.report({
          node,
          messageId: "arrayFilterMap",
          data: { first: inner.name, second: outer.name },
        })
      },
    }
  },
})
