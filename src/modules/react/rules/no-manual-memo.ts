import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { importUses, REACT_SOURCES } from "../internal/react-imports.ts"

const MEMO_APIS: ReadonlySet<string> = new Set([
  "memo",
  "useMemo",
  "useCallback",
])

export const noManualMemo: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `memo`, `useMemo` and `useCallback` from React. The React Compiler memoizes components, values and callbacks, so a manual one only adds dependency lists to get wrong.",
    },
    schema: [],
    messages: {
      memo: "Remove `memo` and export the component itself: the React Compiler memoizes components.",
      useMemo:
        "Remove `useMemo` and compute the value inline during render: the React Compiler memoizes values.",
      useCallback:
        "Remove `useCallback` and declare the function inline: the React Compiler memoizes callbacks.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("react"),
      ImportDeclaration(node) {
        if (!REACT_SOURCES.has(node.source.value)) {
          return
        }
        for (const use of importUses(context, node, MEMO_APIS)) {
          context.report({ node: use.node, messageId: use.name })
        }
      },
    }
  },
})
