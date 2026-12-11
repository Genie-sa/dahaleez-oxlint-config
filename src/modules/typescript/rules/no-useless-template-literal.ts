import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

/** Text a double-quoted string holds as written: no line break, quote or escape. */
const PLAIN = /^[^\n\r'"\\]*$/u

const isUseless = (node: ESTree.TemplateLiteral): boolean =>
  node.expressions.length === 0 &&
  node.parent.type !== "TaggedTemplateExpression" &&
  PLAIN.test(node.quasis[0]?.value.raw ?? "")

export const noUselessTemplateLiteral: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow an untagged template literal with no interpolation whose text a plain string holds as written.",
    },
    fixable: "code",
    schema: [],
    messages: {
      uselessTemplate:
        "Write a plain string literal: a template with no interpolation reads as if something were.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("`")
      },
      TemplateLiteral(node) {
        if (!isUseless(node)) {
          return
        }
        const text = node.quasis[0]?.value.raw ?? ""
        context.report({
          node,
          messageId: "uselessTemplate",
          fix: (fixer) => fixer.replaceText(node, `"${text}"`),
        })
      },
    }
  },
})
