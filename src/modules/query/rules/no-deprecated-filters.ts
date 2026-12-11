import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { staticString, unwrapExpression } from "../../../lib/ast.ts"
import {
  FILTER_METHODS,
  methodName,
  tanstackExport,
} from "../internal/tanstack.ts"

/** Calls whose v4 form took `(key, filters)`, where v5 takes `({ key, ...filters })`. */
const KEY_THEN_FILTERS: ReadonlySet<string> = new Set([
  "invalidateQueries",
  "removeQueries",
  "refetchQueries",
  "cancelQueries",
  "resetQueries",
  "isFetching",
  "useIsFetching",
  "useIsMutating",
])

const FILTER_HOOK_KEYS: ReadonlyMap<string, string> = new Map([
  ["useIsFetching", "queryKey"],
  ["useIsMutating", "mutationKey"],
])

interface FilterCall {
  readonly name: string
  readonly keyProperty: string
}

const filterCall = (
  context: Context,
  call: ESTree.CallExpression
): FilterCall | undefined => {
  const hook = tanstackExport(context, call.callee)
  const hookKey = hook === undefined ? undefined : FILTER_HOOK_KEYS.get(hook)
  if (hook !== undefined && hookKey !== undefined) {
    return { name: hook, keyProperty: hookKey }
  }
  const method = methodName(call)
  return hook === undefined &&
    method !== undefined &&
    FILTER_METHODS.has(method)
    ? { name: method, keyProperty: "queryKey" }
    : undefined
}

const positionalKeyText = (
  context: Context,
  argument: ESTree.Node
): string | undefined => {
  const unwrapped = unwrapExpression(argument)
  if (unwrapped.type === "ArrayExpression") {
    return context.sourceCode.getText(argument)
  }
  return staticString(unwrapped) === undefined
    ? undefined
    : `[${context.sourceCode.getText(argument)}]`
}

const filtersText = (context: Context, filters: ESTree.Node): string => {
  const unwrapped = unwrapExpression(filters)
  if (unwrapped.type !== "ObjectExpression") {
    return `, ...${context.sourceCode.getText(filters)}`
  }
  return unwrapped.properties
    .map((property) => `, ${context.sourceCode.getText(property)}`)
    .join("")
}

export const noDeprecatedFilters: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow the positional query key that TanStack Query v5 removed from `invalidateQueries`, its sibling QueryClient methods, `useIsFetching` and `useIsMutating`. The suggestion rewrites it to the filter-object form.",
    },
    hasSuggestions: true,
    schema: [],
    messages: {
      positionalKey:
        "Pass `{{method}}` a filter object, `{{method}}({ {{keyProperty}}: todoKeys.all() })`. TanStack Query v5 removed the positional key form.",
      wrapInFilter: "Wrap the key in a `{ {{keyProperty}} }` filter object.",
    },
  },
  createOnce(context) {
    return {
      before() {
        const { text } = context.sourceCode
        return (
          text.includes("Queries") ||
          text.includes("useIs") ||
          text.includes("isFetching")
        )
      },
      CallExpression(node) {
        const call = filterCall(context, node)
        const [key, filters] = node.arguments
        if (
          call === undefined ||
          key === undefined ||
          key.type === "SpreadElement"
        ) {
          return
        }
        const keyText = positionalKeyText(context, key)
        if (keyText === undefined) {
          return
        }
        const mergesFilters =
          KEY_THEN_FILTERS.has(call.name) &&
          filters !== undefined &&
          filters.type !== "SpreadElement"
        const end = mergesFilters ? filters.range[1] : key.range[1]
        const replacement = `{ ${call.keyProperty}: ${keyText}${mergesFilters ? filtersText(context, filters) : ""} }`
        const data = { method: call.name, keyProperty: call.keyProperty }
        context.report({
          node: key,
          messageId: "positionalKey",
          data,
          suggest: [
            {
              messageId: "wrapInFilter",
              data,
              fix: (fixer) =>
                fixer.replaceTextRange([key.range[0], end], replacement),
            },
          ],
        })
      },
    }
  },
})
