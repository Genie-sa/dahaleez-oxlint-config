import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { stringListOption } from "../../../lib/options.ts"
import { isMarkedLiteral, textStrings } from "../internal/text.ts"

/** Attributes a user reads or hears. Ids, references (`aria-labelledby`), classes, URLs and `data-*` carry no copy. */
const DEFAULT_ATTRIBUTES: ReadonlyArray<string> = [
  "alt",
  "aria-description",
  "aria-label",
  "aria-placeholder",
  "aria-roledescription",
  "aria-valuetext",
  "label",
  "placeholder",
  "title",
  "accessibilityHint",
  "accessibilityLabel",
]

const attributeName = (attribute: ESTree.JSXAttribute): string =>
  attribute.name.type === "JSXIdentifier"
    ? attribute.name.name
    : `${attribute.name.namespace.name}:${attribute.name.name.name}`

const valueStrings = (
  value: ESTree.JSXAttribute["value"]
): ReadonlyArray<ESTree.Node> => {
  if (
    value === null ||
    value.type === "JSXElement" ||
    value.type === "JSXFragment"
  ) {
    return []
  }
  if (value.type === "Literal") {
    return textStrings(value)
  }
  return value.expression.type === "JSXEmptyExpression"
    ? []
    : textStrings(value.expression)
}

export const noBareAttrs: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow a literal string on a user-visible JSX attribute, `alt`, `title`, `placeholder`, `aria-label`, `label` and the like, instead of a translation.",
    },
    schema: [
      {
        type: "object",
        properties: {
          attributes: {
            type: "array",
            items: { type: "string" },
            uniqueItems: true,
            description:
              "Attributes checked for literal text, by full name (`xlink:title` for a namespaced one). Replaces the default list.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      bareAttr:
        'Pass a translation as `{{attribute}}`, `{{attribute}}={t("form.email")}`, and add the key to every locale.',
    },
  },
  createOnce(context) {
    let attributes: ReadonlySet<string> = new Set()
    return {
      before() {
        attributes = new Set(
          stringListOption(context, "attributes") ?? DEFAULT_ATTRIBUTES
        )
      },
      JSXAttribute(node) {
        const attribute = attributeName(node)
        if (!attributes.has(attribute) || isMarkedLiteral(node)) {
          return
        }
        for (const text of valueStrings(node.value)) {
          context.report({
            node: text,
            messageId: "bareAttr",
            data: { attribute },
          })
        }
      },
    }
  },
})
