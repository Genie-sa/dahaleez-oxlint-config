import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { nearestFunction, staticMemberName } from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { nestingViolation } from "../internal/html-nesting.ts"
import {
  attributeString,
  intrinsicTag,
  hasExplicitAttribute,
} from "../internal/jsx.ts"

const FOREIGN_ROOTS: ReadonlySet<string> = new Set(["svg", "math"])
const FRESH_CONTEXTS: ReadonlySet<string> = new Set([
  "foreignObject",
  "template",
])
const ALWAYS_INTERACTIVE: ReadonlySet<string> = new Set([
  "button",
  "details",
  "embed",
  "iframe",
  "select",
  "textarea",
])
const RENDERING_ARRAY_METHODS: ReadonlySet<string> = new Set(["map", "flatMap"])
/** Nodes JSX passes through unchanged on its way to the parent element: fragments, `{…}`, arrays, `&&`, `?.` and type-only wrappers. */
const PASS_THROUGH: ReadonlySet<string> = new Set([
  "JSXFragment",
  "JSXExpressionContainer",
  "ArrayExpression",
  "LogicalExpression",
  "ChainExpression",
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
])

/** The `.map(…)` / `.flatMap(…)` call that renders `callback`'s result in place. */
const renderingCall = (
  callback: FunctionNode
): ESTree.CallExpression | undefined => {
  const call = callback.parent
  if (call.type !== "CallExpression" || call.arguments[0] !== callback) {
    return undefined
  }
  const method = staticMemberName(call.callee)
  return method !== undefined && RENDERING_ARRAY_METHODS.has(method)
    ? call
    : undefined
}

/** The node `child`'s markup flows through on its way up to its rendering parent, or `undefined` where it leaves the tree. */
const renderedThrough = (
  node: ESTree.Node,
  child: ESTree.Node
): ESTree.Node | undefined => {
  if (PASS_THROUGH.has(node.type)) {
    return node
  }
  if (node.type === "ConditionalExpression") {
    return child === node.test ? undefined : node
  }
  if (node.type === "ArrowFunctionExpression") {
    return renderingCall(node)
  }
  if (node.type !== "ReturnStatement") {
    return undefined
  }
  const callback = nearestFunction(node)
  return callback === undefined ? undefined : renderingCall(callback)
}

const renderingParent = (
  element: ESTree.JSXElement
): ESTree.JSXElement | undefined => {
  let child: ESTree.Node = element
  for (
    let parent: ESTree.Node | null = element.parent;
    parent !== null;
    parent = child.parent
  ) {
    if (parent.type === "JSXElement") {
      return parent
    }
    const next = renderedThrough(parent, child)
    if (next === undefined) {
      return undefined
    }
    child = next
  }
  return undefined
}

/** The intrinsic tags above `element` in one JSX tree, nearest first; `undefined` inside SVG or MathML. */
const visibleAncestors = (
  element: ESTree.JSXElement
): ReadonlyArray<string> | undefined => {
  const ancestors: Array<string> = []
  for (
    let parent = renderingParent(element);
    parent !== undefined;
    parent = renderingParent(parent)
  ) {
    const tag = intrinsicTag(parent.openingElement)
    if (tag === undefined || FRESH_CONTEXTS.has(tag)) {
      break
    }
    if (FOREIGN_ROOTS.has(tag)) {
      return undefined
    }
    ancestors.push(tag)
  }
  return ancestors
}

const isInteractive = (
  context: Context,
  opening: ESTree.JSXOpeningElement,
  tag: string
): boolean => {
  if (ALWAYS_INTERACTIVE.has(tag)) {
    return true
  }
  switch (tag) {
    case "a":
      return hasExplicitAttribute(opening, ["href"])
    case "input": {
      const type = attributeString(context, opening, ["type"])
      return type !== undefined && type.toLowerCase() !== "hidden"
    }
    case "audio":
    case "video":
      return hasExplicitAttribute(opening, ["controls"])
    case "img":
      return hasExplicitAttribute(opening, ["useMap", "usemap"])
    default:
      return false
  }
}

export const jsxNoForbiddenNesting: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow intrinsic JSX elements inside parents whose HTML content model forbids them. The browser parser repairs some nestings into a different DOM, which React reports as a hydration error.",
    },
    schema: [],
    messages: {
      parserChild:
        "HTML forbids <{{tag}}> as a direct child of <{{ancestor}}>. The browser parser moves it, and React reports a hydration error. Place <{{tag}}> under a parent that accepts it.",
      tableRow:
        "HTML forbids <tr> as a direct child of <table>. The browser parser inserts a <tbody>, and React reports a hydration error. Wrap the rows in <tbody>, <thead> or <tfoot>.",
      parserDescendant:
        "HTML forbids <{{tag}}> inside <{{ancestor}}>. The browser parser closes <{{ancestor}}> before <{{tag}}>, and React reports a hydration error. Make the two elements siblings, or change the outer element to one that accepts <{{tag}}>.",
      contentModel:
        "HTML forbids <{{tag}}> inside <{{ancestor}}>. The browser keeps the nesting, but clicks, focus and screen readers handle the inner element inconsistently. Make the two elements siblings. Give a stray <li> a <ul>, <ol> or <menu> parent.",
    },
  },
  createOnce(context) {
    return {
      JSXElement(node) {
        const tag = intrinsicTag(node.openingElement)
        const ancestors = tag === undefined ? undefined : visibleAncestors(node)
        if (tag === undefined || ancestors === undefined) {
          return
        }
        const violation = nestingViolation(
          tag,
          ancestors,
          isInteractive(context, node.openingElement, tag)
        )
        if (violation === undefined) {
          return
        }
        context.report({
          node: node.openingElement,
          messageId:
            tag === "tr" && violation.ancestor === "table"
              ? "tableRow"
              : violation.kind,
          data: { tag, ancestor: violation.ancestor },
        })
      },
    }
  },
})
