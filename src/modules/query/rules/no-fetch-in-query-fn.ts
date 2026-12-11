import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { findInSubtree, keyName } from "../../../lib/ast.ts"
import { isGlobalFetch } from "../internal/fetch.ts"

const FUNCTION_KEYS: ReadonlySet<string> = new Set(["queryFn", "mutationFn"])

export const noFetchInQueryFn: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow calling the global `fetch` inside a `queryFn` or `mutationFn`, in favor of a typed request function.",
    },
    schema: [],
    messages: {
      noFetch:
        "Call a typed request function from this `{{key}}` instead of `fetch`: one that checks `response.ok`, decodes the body and sets auth. `fetch` resolves on a 404 or 500, so the query caches the error response as data.",
    },
  },
  createOnce(context) {
    return {
      before() {
        const { text } = context.sourceCode
        return (
          text.includes("fetch") &&
          (text.includes("queryFn") || text.includes("mutationFn"))
        )
      },
      Property(node) {
        const key = keyName(node.key, node.computed)
        if (key === undefined || !FUNCTION_KEYS.has(key)) {
          return
        }
        const call = findInSubtree(node.value, (inner) =>
          isGlobalFetch(context, inner)
        )
        if (call !== undefined) {
          context.report({ node: call, messageId: "noFetch", data: { key } })
        }
      },
    }
  },
})
