import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  staticMemberName,
  unwrapChain,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { constInitializer } from "../../../lib/scope.ts"
import {
  attributeName,
  CLASS_ATTRIBUTE,
  CLASS_BINDING,
  CLASS_MARKER,
  isJoiningCall,
} from "../internal/classes.ts"

const JOIN_METHODS: ReadonlySet<string> = new Set(["join", "concat"])

/** A class value whose string is decided at render time, so utilities can collide. */
const isDynamic = (context: Context, node: ESTree.Node): boolean => {
  const unwrapped = unwrapExpression(node)
  switch (unwrapped.type) {
    case "ConditionalExpression":
    case "LogicalExpression":
      return true
    case "TemplateLiteral":
      return unwrapped.expressions.length > 0
    case "BinaryExpression":
      return unwrapped.operator === "+"
    case "CallExpression":
      return (
        JOIN_METHODS.has(
          staticMemberName(unwrapChain(unwrapped.callee)) ?? ""
        ) || isJoiningCall(context, unwrapped)
      )
    default:
      return false
  }
}

const isStringish = (node: ESTree.Node): boolean => {
  const unwrapped = unwrapExpression(node)
  switch (unwrapped.type) {
    case "Literal":
      return typeof unwrapped.value === "string"
    case "TemplateLiteral":
      return true
    case "ConditionalExpression":
      return (
        isStringish(unwrapped.consequent) || isStringish(unwrapped.alternate)
      )
    case "LogicalExpression":
      return isStringish(unwrapped.right)
    case "BinaryExpression":
      return isStringish(unwrapped.left) || isStringish(unwrapped.right)
    default:
      return false
  }
}

/** A class-named binding whose value is a dynamic class string; a ternary between two style objects is not one. */
const isDynamicClassBinding = (
  context: Context,
  name: string,
  init: ESTree.Node
): boolean =>
  CLASS_BINDING.test(name) &&
  isDynamic(context, init) &&
  (unwrapExpression(init).type === "CallExpression" || isStringish(init))

export const preferCn: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require a dynamic class value to go through `cn(…)` before it reaches a `class`, `className` or `*ClassName` prop, and a class-named binding to be built with it.",
    },
    schema: [],
    messages: {
      attribute:
        "Wrap this class value in `cn(…)`, so a later Tailwind utility wins over an earlier one setting the same property.",
      precomputed:
        "Wrap this value in `cn(…)` where it reaches the class prop, or build it with `cn(…)` where it is declared.",
      declaration:
        "Build this class value with `cn(…)` instead of joining it by hand, so conflicting utilities resolve and falsy parts drop out.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return CLASS_MARKER.test(context.sourceCode.text)
      },
      VariableDeclarator(node) {
        if (
          node.id.type === "Identifier" &&
          node.init !== null &&
          isDynamicClassBinding(context, node.id.name, node.init)
        ) {
          context.report({ node, messageId: "declaration" })
        }
      },
      JSXAttribute(node) {
        if (
          !CLASS_ATTRIBUTE.test(attributeName(node)) ||
          node.value?.type !== "JSXExpressionContainer"
        ) {
          return
        }
        const { expression } = node.value
        if (expression.type === "JSXEmptyExpression") {
          return
        }
        if (isDynamic(context, expression)) {
          context.report({ node, messageId: "attribute" })
          return
        }
        const value = unwrapExpression(expression)
        if (value.type !== "Identifier") {
          return
        }
        const init = constInitializer(context, value)
        if (
          init !== undefined &&
          isDynamic(context, init) &&
          !isDynamicClassBinding(context, value.name, init)
        ) {
          context.report({ node, messageId: "precomputed" })
        }
      },
    }
  },
})
