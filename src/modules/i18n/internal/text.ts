import type { Context, ESTree } from "@oxlint/plugins"

import { ancestors, staticString, unwrapExpression } from "../../../lib/ast.ts"
import { importOf } from "../../../lib/imports.ts"

const LETTER = /\p{L}/u

/** Whether `text` holds a letter in any script; punctuation, digits and emoji alone need no translation. */
export const hasLetter = (text: string): boolean => LETTER.test(text)

/**
 * The string literals and templates in `node` that end up as text, through
 * ternaries, `&&` / `||` / `??` and `+`: `open ? "Close" : "Open"` yields
 * both. Tagged templates (Lingui's `` t`…` ``) and calls are translations, not text.
 */
export const textStrings = (node: ESTree.Node): ReadonlyArray<ESTree.Node> => {
  const unwrapped = unwrapExpression(node)
  switch (unwrapped.type) {
    case "Literal":
      return typeof unwrapped.value === "string" && hasLetter(unwrapped.value)
        ? [unwrapped]
        : []
    case "TemplateLiteral":
      return unwrapped.quasis.some((quasi) =>
        hasLetter(quasi.value.cooked ?? quasi.value.raw)
      )
        ? [unwrapped]
        : []
    case "ConditionalExpression":
      return [
        ...textStrings(unwrapped.consequent),
        ...textStrings(unwrapped.alternate),
      ]
    case "LogicalExpression":
      return unwrapped.operator === "&&"
        ? textStrings(unwrapped.right)
        : [...textStrings(unwrapped.left), ...textStrings(unwrapped.right)]
    case "BinaryExpression":
      return unwrapped.operator === "+"
        ? [...textStrings(unwrapped.left), ...textStrings(unwrapped.right)]
        : []
    default:
      return []
  }
}

const isNoTranslate = (attribute: ESTree.JSXAttributeItem): boolean => {
  if (
    attribute.type !== "JSXAttribute" ||
    attribute.name.type !== "JSXIdentifier" ||
    attribute.name.name !== "translate" ||
    attribute.value === null
  ) {
    return false
  }
  const { value } = attribute
  const expression =
    value.type === "JSXExpressionContainer" ? value.expression : value
  return (
    expression.type !== "JSXEmptyExpression" &&
    staticString(expression) === "no"
  )
}

/** Inside an element marked `translate="no"`, which HTML defines as text that stays as written in every locale. */
export const isMarkedLiteral = (node: ESTree.Node): boolean =>
  [node, ...ancestors(node)].some(
    (ancestor) =>
      ancestor.type === "JSXElement" &&
      ancestor.openingElement.attributes.some((attribute) =>
        isNoTranslate(attribute)
      )
  )

const PASSTHROUGH_IMPORTS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["react-i18next", new Set(["Trans"])],
  ["@lingui/react", new Set(["Trans"])],
  [
    "@lingui/react/macro",
    new Set(["Trans", "Plural", "Select", "SelectOrdinal"]),
  ],
  ["@lingui/macro", new Set(["Trans", "Plural", "Select", "SelectOrdinal"])],
])

const isPassthroughImport = (
  context: Context,
  name: ESTree.JSXElementName
): boolean => {
  const local = name.type === "JSXMemberExpression" ? name.object : name
  if (local.type !== "JSXIdentifier") {
    return false
  }
  const binding = importOf(context, local)
  const exported =
    name.type === "JSXMemberExpression" ? name.property.name : binding?.imported
  return (
    binding !== undefined &&
    exported !== undefined &&
    (name.type === "JSXMemberExpression") ===
      (binding.imported === undefined) &&
    PASSTHROUGH_IMPORTS.get(binding.source)?.has(exported) === true
  )
}

/** Host elements whose content is code or markup, not prose. */
const LITERAL_HOSTS: ReadonlySet<string> = new Set([
  "code",
  "kbd",
  "pre",
  "samp",
  "script",
  "style",
])

/**
 * Inside an element whose content is translation source or code: a
 * passthrough component named in `components` (by tag text), Lingui's or
 * react-i18next's `Trans` / `Plural` / `Select` / `SelectOrdinal` (by import),
 * or `<code>`, `<kbd>`, `<pre>`, `<samp>`, `<script>`, `<style>`.
 */
export const isInsideExemptElement = (
  context: Context,
  node: ESTree.Node,
  components: ReadonlySet<string>
): boolean =>
  [...ancestors(node)].some((ancestor) => {
    if (ancestor.type !== "JSXElement") {
      return false
    }
    const { name } = ancestor.openingElement
    const tag = context.sourceCode.getText(name)
    return (
      components.has(tag) ||
      LITERAL_HOSTS.has(tag) ||
      isPassthroughImport(context, name)
    )
  })
