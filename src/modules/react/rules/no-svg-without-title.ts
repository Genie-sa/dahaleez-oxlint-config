import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  attributeName,
  childNames,
  identifierTag,
  NAMING_ATTRIBUTES,
  namedBy,
} from "../internal/jsx.ts"

const DECORATIVE_ROLES: ReadonlySet<string> = new Set(["presentation", "none"])

/** `aria-hidden`, `aria-hidden="true"` and `aria-hidden={x}` all hide it; only an explicit false does not. */
const hidesItself = (value: ESTree.JSXAttributeValue | null): boolean => {
  if (value?.type === "Literal") {
    return value.value !== "false"
  }
  if (value?.type !== "JSXExpressionContainer") {
    return true
  }
  const { expression } = value
  return !(
    expression.type === "Literal" &&
    (expression.value === false || expression.value === "false")
  )
}

const isDecorativeRole = (value: ESTree.JSXAttributeValue | null): boolean =>
  value?.type === "Literal" && DECORATIVE_ROLES.has(value.value)

const marksItNamed = (attribute: ESTree.JSXAttributeItem): boolean => {
  if (attribute.type !== "JSXAttribute") {
    return false
  }
  const name = attributeName(attribute)
  if (name === "aria-hidden") {
    return hidesItself(attribute.value)
  }
  if (name === "role") {
    return isDecorativeRole(attribute.value)
  }
  return namedBy(attribute, NAMING_ATTRIBUTES)
}

/** A `<title>` child, once it holds text, a real expression, or an element of its own. */
const isTitleWithContent = (
  context: Context,
  child: ESTree.JSXChild
): boolean =>
  child.type === "JSXElement" &&
  identifierTag(child.openingElement) === "title" &&
  child.children.some(
    (held) =>
      childNames(context, held) ||
      held.type === "JSXElement" ||
      held.type === "JSXFragment"
  )

export const noSvgWithoutTitle: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require an accessible name on an inline `<svg>`: a `<title>` child with content, an `aria-label`, or a marker that it is decorative. A self-closing `<svg />` reports too.",
    },
    schema: [],
    messages: {
      missingName:
        'Give this `<svg>` a `<title>` child with content, or an `aria-label`. If it carries no meaning of its own, mark it `aria-hidden="true"`.',
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("<svg"),
      JSXElement(node) {
        const opening = node.openingElement
        if (identifierTag(opening) !== "svg") {
          return
        }
        if (
          opening.attributes.some((attribute) => marksItNamed(attribute)) ||
          node.children.some((child) => isTitleWithContent(context, child))
        ) {
          return
        }
        context.report({ node: opening.name, messageId: "missingName" })
      },
    }
  },
})
