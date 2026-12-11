import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

/** The React Compiler's opt-out directives; `"use no forget"` is the older spelling it still honours. */
const OPT_OUTS: ReadonlySet<string> = new Set(["use no memo", "use no forget"])

export const noUseNoMemo: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Disallow the `"use no memo"` directive, and its older `"use no forget"` spelling. It removes a component or file from the React Compiler, which hides the bailout instead of fixing it.',
    },
    schema: [],
    messages: {
      noUseNoMemo:
        'Delete `"{{directive}}"` and fix what the React Compiler bails out on. The directive opts this code out of the compiler, so it alone stops being memoized and the bailout is hidden instead of fixed.',
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("use no "),
      ExpressionStatement(node) {
        const directive = node.directive ?? undefined
        if (directive === undefined || !OPT_OUTS.has(directive)) {
          return
        }
        context.report({ node, messageId: "noUseNoMemo", data: { directive } })
      },
    }
  },
})
