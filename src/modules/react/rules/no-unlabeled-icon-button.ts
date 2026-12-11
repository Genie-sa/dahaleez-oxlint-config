import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { findInSubtree } from "../../../lib/ast.ts"
import {
  attributeHasContent,
  attributeName,
  childNames,
  identifierTag,
  NAMING_ATTRIBUTES,
  namedBy,
} from "../internal/jsx.ts"

const BUTTON_TAGS: ReadonlySet<string> = new Set(["button", "Button"])

const hasAltText = (attribute: ESTree.JSXAttributeItem): boolean =>
  attribute.type === "JSXAttribute" &&
  attributeName(attribute) === "alt" &&
  attributeHasContent(attribute.value)

const isLabeledImage = (node: ESTree.Node): boolean =>
  node.type === "JSXOpeningElement" &&
  identifierTag(node) === "img" &&
  node.attributes.some((attribute) => hasAltText(attribute))

export const noUnlabeledIconButton: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require an accessible name on an icon-only `<button>` or `<Button>`. Without a label, visible text or image alt text, a screen reader cannot reach the control.",
    },
    schema: [],
    messages: {
      missingName:
        "Add an `aria-label` (or `aria-labelledby`), or render visible text, so this icon-only button has an accessible name.",
    },
  },
  createOnce(context) {
    const names = (node: ESTree.Node): boolean =>
      childNames(context, node) || isLabeledImage(node)

    return {
      before: () => /button/iu.test(context.sourceCode.text),
      JSXElement(node) {
        const opening = node.openingElement
        const tag = identifierTag(opening)
        if (tag === undefined || !BUTTON_TAGS.has(tag)) {
          return
        }
        if (
          opening.attributes.some((attribute) =>
            namedBy(attribute, NAMING_ATTRIBUTES)
          )
        ) {
          return
        }
        if (
          !node.children.some(
            (child) =>
              child.type === "JSXElement" || child.type === "JSXFragment"
          )
        ) {
          return
        }
        if (
          node.children.some(
            (child) => findInSubtree(child, names) !== undefined
          )
        ) {
          return
        }
        context.report({ node: opening.name, messageId: "missingName" })
      },
    }
  },
})
