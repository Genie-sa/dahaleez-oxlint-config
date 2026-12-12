import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { tsrsServices } from "../../../lib/tsrs.ts"
import { definitionInputs } from "../internal/component.ts"

const checkHandlers = (
  context: Context,
  record: ESTree.ObjectExpression
): void => {
  const { text } = context.sourceCode
  for (const [index, current] of record.properties.entries()) {
    const previous = record.properties[index - 1]
    if (previous?.type !== "Property" || current.type !== "Property") {
      continue
    }
    const gap = text.slice(previous.end, current.start)
    if (/\n[\t ]*\r?\n/u.test(gap)) {
      continue
    }
    const report = { node: current.key, messageId: "spacing" }
    const newline = /^(?:[\t ]*,[\t ]*)(\r?\n)[\t ]*$/u.exec(gap)?.[1]
    if (newline === undefined) {
      context.report(report)
      continue
    }
    const offset = previous.end + gap.indexOf(newline)
    context.report({
      ...report,
      fix: (fixer) => fixer.insertTextBeforeRange([offset, offset], newline),
    })
  }
}

export const separateUpdateHandlers: Rule = defineRule({
  meta: {
    type: "layout",
    docs: {
      description:
        "Separate adjacent Effect UI update handlers with a blank line. Autofix whitespace between handlers on consecutive lines.",
    },
    schema: [],
    fixable: "whitespace",
    messages: {
      spacing:
        "Insert a blank line before this update handler so each message case stands apart.",
    },
  },
  createOnce(context) {
    const inputs = definitionInputs(context, "update")
    return {
      before() {
        inputs.reset()
        return context.sourceCode.text.includes("update")
      },
      CallExpression: inputs.collect,
      "Program:exit"() {
        for (const input of inputs.values(() => tsrsServices(context))) {
          if (input.type === "ObjectExpression") {
            checkHandlers(context, input)
          }
        }
      },
    }
  },
})
