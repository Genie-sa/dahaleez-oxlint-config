import type { Context, ESTree } from "@oxlint/plugins"

import { staticString } from "../../../lib/ast.ts"
import { constValue } from "../../../lib/scope.ts"

/** `aria-label`, or `xlink:href` for a namespaced attribute. */
export const attributeName = (attribute: ESTree.JSXAttribute): string =>
  attribute.name.type === "JSXIdentifier"
    ? attribute.name.name
    : `${attribute.name.namespace.name}:${attribute.name.name.name}`

/** The lowercase tag of an intrinsic element: `div`, `button`. `undefined` for a component or a member tag. */
export const intrinsicTag = (
  opening: ESTree.JSXOpeningElement
): string | undefined =>
  opening.name.type === "JSXIdentifier" && /^[a-z]/u.test(opening.name.name)
    ? opening.name.name
    : undefined

/** The tag a plain identifier names: `button`, `Button`. `undefined` for `<a.b>` and `<a:b>`. */
export const identifierTag = (
  opening: ESTree.JSXOpeningElement
): string | undefined =>
  opening.name.type === "JSXIdentifier" ? opening.name.name : undefined

/**
 * The attribute that decides `names` on this element: the last one named, or
 * a spread after it, which may override it.
 */
export const effectiveAttribute = (
  opening: ESTree.JSXOpeningElement,
  names: ReadonlyArray<string>
): ESTree.JSXAttributeItem | undefined =>
  opening.attributes.findLast(
    (attribute) =>
      attribute.type === "JSXSpreadAttribute" ||
      names.includes(attributeName(attribute))
  )

/**
 * The string an attribute statically holds: `""` when absent or valueless,
 * `undefined` when a spread or a dynamic value decides it.
 */
export const attributeString = (
  context: Context,
  opening: ESTree.JSXOpeningElement,
  names: ReadonlyArray<string>
): string | undefined => {
  const attribute = effectiveAttribute(opening, names)
  if (attribute === undefined) {
    return ""
  }
  if (attribute.type === "JSXSpreadAttribute") {
    return undefined
  }
  const { value } = attribute
  if (value === null) {
    return ""
  }
  if (value.type !== "JSXExpressionContainer") {
    return staticString(value)
  }
  return value.expression.type === "JSXEmptyExpression"
    ? undefined
    : staticString(constValue(context, value.expression))
}

/** Written on the element, and not as `={false}` or `={null}`. A spread that may override it does not count. */
export const hasExplicitAttribute = (
  opening: ESTree.JSXOpeningElement,
  names: ReadonlyArray<string>
): boolean => {
  const attribute = effectiveAttribute(opening, names)
  if (attribute?.type !== "JSXAttribute") {
    return false
  }
  if (attribute.value?.type !== "JSXExpressionContainer") {
    return true
  }
  const { expression } = attribute.value
  return !(
    expression.type === "Literal" &&
    (expression.value === false || expression.value === null)
  )
}

/** `hasExplicitAttribute`, or a spread after it that may set it. */
export const mayHaveAttribute = (
  opening: ESTree.JSXOpeningElement,
  names: ReadonlyArray<string>
): boolean =>
  effectiveAttribute(opening, names)?.type === "JSXSpreadAttribute" ||
  hasExplicitAttribute(opening, names)

/** The two attributes that name an element outright. */
export const NAMING_ATTRIBUTES: ReadonlySet<string> = new Set([
  "aria-label",
  "aria-labelledby",
])

/** An expression a screen reader reads as nothing: `{null}`, `{false}`, `{""}`, `{}`. */
const TRIVIAL_EXPRESSION = /^(?:null|undefined|false|true|""|''|``)?$/u

/** `aria-label=""` names nothing, so an attribute has to carry content to count. */
export const attributeHasContent = (
  value: ESTree.JSXAttributeValue | null
): boolean => {
  if (value?.type === "Literal") {
    return value.value.trim() !== ""
  }
  return value?.type === "JSXExpressionContainer"
}

/** Whether `attribute` is one of `wanted` and carries content. */
export const namedBy = (
  attribute: ESTree.JSXAttributeItem,
  wanted: ReadonlySet<string>
): boolean =>
  attribute.type === "JSXAttribute" &&
  wanted.has(attributeName(attribute)) &&
  attributeHasContent(attribute.value)

/** Whether a JSX child puts text where a screen reader reaches it. */
export const childNames = (context: Context, child: ESTree.Node): boolean => {
  if (child.type === "JSXText") {
    return child.value.trim() !== ""
  }
  if (child.type !== "JSXExpressionContainer") {
    return false
  }
  return !TRIVIAL_EXPRESSION.test(
    context.sourceCode.getText(child.expression).trim()
  )
}
