import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { stringListOption } from "../../../lib/options.ts"
import {
  hasLetter,
  isInsideExemptElement,
  isMarkedLiteral,
  textStrings,
} from "../internal/text.ts"

const DEFAULT_COMPONENTS: ReadonlyArray<string> = ["Trans"]

const isChild = (node: ESTree.Node): boolean =>
  node.parent?.type === "JSXElement" || node.parent?.type === "JSXFragment"

export const noBareText: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow user-visible text written into JSX children, as text or as a string expression, instead of going through a translation.",
    },
    schema: [
      {
        type: "object",
        properties: {
          components: {
            type: "array",
            items: { type: "string" },
            uniqueItems: true,
            description:
              'Components whose children are translation source, matched by tag text (`"Trans"`, `"I18n.Trans"`). Replaces the default `["Trans"]`. Lingui\'s and react-i18next\'s `Trans`, `Plural`, `Select` and `SelectOrdinal` are recognized by import either way.',
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      bareText:
        'Translate this text, `{t("checkout.title")}`, or wrap it in `<Trans>` when it holds markup, and add the key to every locale. Mark a brand name or sample data `translate="no"`.',
    },
  },
  createOnce(context) {
    let components: ReadonlySet<string> = new Set()
    const report = (node: ESTree.Node): void => {
      if (
        !isMarkedLiteral(node) &&
        !isInsideExemptElement(context, node, components)
      ) {
        context.report({ node, messageId: "bareText" })
      }
    }
    return {
      before() {
        components = new Set(
          stringListOption(context, "components") ?? DEFAULT_COMPONENTS
        )
      },
      JSXText(node) {
        if (isChild(node) && hasLetter(node.value)) {
          report(node)
        }
      },
      JSXExpressionContainer(node) {
        if (isChild(node) && node.expression.type !== "JSXEmptyExpression") {
          for (const text of textStrings(node.expression)) {
            report(text)
          }
        }
      },
    }
  },
})
