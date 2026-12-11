import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { unwrapExpression } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { importOf } from "../../../lib/imports.ts"
import { constInitializer } from "../../../lib/scope.ts"

/** Span constructors whose name is the first argument. */
const LEADING_NAME: ReadonlySet<string> = new Set([
  "Effect.fn",
  "Effect.useSpan",
  "Effect.makeSpan",
  "Effect.makeSpanScoped",
  "Layer.span",
])

/** Dual span wrappers: the name is the first argument data-last and the second data-first. */
const DUAL_NAME: ReadonlySet<string> = new Set([
  "Effect.withSpan",
  "Effect.withSpanScoped",
  "Effect.withLogSpan",
  "Layer.withSpan",
  "Stream.withSpan",
])

const nameArguments = (
  context: Context,
  node: ESTree.CallExpression
): ReadonlyArray<ESTree.Node> => {
  const ref = effectRef(context, node.callee)
  const qualified = ref === undefined ? "" : `${ref.module}.${ref.member}`
  const [first, second] = node.arguments
  if (LEADING_NAME.has(qualified)) {
    return first === undefined ? [] : [first]
  }
  return DUAL_NAME.has(qualified)
    ? [first, second].filter((argument) => argument !== undefined)
    : []
}

/**
 * A name built only from literals, same-file `const`s and imported bindings
 * is fixed: interpolating a module constant adds no cardinality.
 */
const isStaticSpanName = (
  context: Context,
  node: ESTree.Node,
  seen: Set<ESTree.Node>
): boolean => {
  const value = unwrapExpression(node)
  if (seen.has(value)) {
    return false
  }
  seen.add(value)
  switch (value.type) {
    case "Literal":
      return (
        typeof value.value === "string" ||
        typeof value.value === "number" ||
        typeof value.value === "boolean"
      )
    case "TemplateLiteral":
      return value.expressions.every((part) =>
        isStaticSpanName(context, part, seen)
      )
    case "BinaryExpression":
      return (
        value.operator === "+" &&
        isStaticSpanName(context, value.left, seen) &&
        isStaticSpanName(context, value.right, seen)
      )
    case "Identifier": {
      if (importOf(context, value) !== undefined) {
        return true
      }
      const initializer = constInitializer(context, value)
      return (
        initializer !== undefined &&
        isStaticSpanName(context, initializer, seen)
      )
    }
    default:
      return false
  }
}

const isComposedString = (node: ESTree.Node): boolean => {
  const value = unwrapExpression(node)
  if (value.type === "TemplateLiteral") {
    return value.expressions.length > 0
  }
  if (value.type !== "BinaryExpression" || value.operator !== "+") {
    return false
  }
  return [value.left, value.right].some((side) => {
    const operand = unwrapExpression(side)
    return (
      (operand.type === "Literal" && typeof operand.value === "string") ||
      operand.type === "TemplateLiteral" ||
      isComposedString(operand)
    )
  })
}

export const noDynamicSpanName: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow span names built from runtime values in `Effect.fn`, `Effect.withSpan` and the other span constructors.",
    },
    schema: [],
    messages: {
      dynamicSpanName:
        'Use a literal span name and put the values in span attributes: `Effect.withSpan("users.load", { attributes: { userId } })`. A name built from runtime values becomes a separate span name per value.',
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        for (const argument of nameArguments(context, node)) {
          if (
            isComposedString(argument) &&
            !isStaticSpanName(context, argument, new Set())
          ) {
            context.report({ node: argument, messageId: "dynamicSpanName" })
          }
        }
      },
    }
  },
})
