import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { propertiesNamed, unwrapExpression } from "../../../lib/ast.ts"
import {
  FILTER_METHODS,
  methodName,
  queryOptionObjects,
  tanstackExport,
} from "../internal/tanstack.ts"

const POSITIONAL_KEY_METHODS: ReadonlySet<string> = new Set([
  "getQueryData",
  "setQueryData",
  "getQueryState",
])

const FILTER_HOOKS: ReadonlySet<string> = new Set(["useIsFetching"])

const filterObject = (
  call: ESTree.CallExpression,
  isFilterCall: boolean
): ReadonlyArray<ESTree.ObjectExpression> => {
  const first = call.arguments[0]
  if (!isFilterCall || first === undefined) {
    return []
  }
  const unwrapped = unwrapExpression(first)
  return unwrapped.type === "ObjectExpression" ? [unwrapped] : []
}

const inlineArray = (node: ESTree.Node): ESTree.ArrayExpression | undefined => {
  const unwrapped = unwrapExpression(node)
  return unwrapped.type === "ArrayExpression" ? unwrapped : undefined
}

export const noInlineKeys: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow a query key written as an array literal where a query is read, written or invalidated, instead of coming from a key factory or `queryOptions`.",
    },
    schema: [],
    messages: {
      inlineKey:
        "Build this key in a query key factory or `queryOptions` and reference it, `queryKey: todoKeys.detail(id)`, so every read, write and invalidation of the entry spells the same key.",
      inlinePositionalKey:
        "Pass `{{method}}` a key from a query key factory, `{{method}}(todoKeys.detail(id))`, so it names the entry the query caches under.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("Query")
      },
      CallExpression(node) {
        const method = methodName(node)
        if (method !== undefined && POSITIONAL_KEY_METHODS.has(method)) {
          const [first] = node.arguments
          const key = first === undefined ? undefined : inlineArray(first)
          if (key !== undefined) {
            context.report({
              node: key,
              messageId: "inlinePositionalKey",
              data: { method },
            })
          }
          return
        }
        const isFilterCall =
          FILTER_METHODS.has(method ?? "") ||
          FILTER_HOOKS.has(tanstackExport(context, node.callee) ?? "")
        const objects = [
          ...queryOptionObjects(context, node, { factories: false }),
          ...filterObject(node, isFilterCall),
        ]
        for (const options of objects) {
          for (const property of propertiesNamed(options, "queryKey")) {
            const key = inlineArray(property.value)
            if (key !== undefined) {
              context.report({ node: key, messageId: "inlineKey" })
            }
          }
        }
      },
    }
  },
})
