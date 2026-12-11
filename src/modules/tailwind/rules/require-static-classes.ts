import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { memberName, staticString, unwrapExpression } from "../../../lib/ast.ts"
import { constInitializer } from "../../../lib/scope.ts"
import {
  attributeName,
  CLASS_ATTRIBUTE,
  CLASS_BINDING,
  isClassBuilderCall,
} from "../internal/classes.ts"

/** Possible edges of a class string. An empty branch leaves the preceding token exposed. */
interface Edges {
  readonly startsToken: boolean
  readonly endsToken: boolean
  readonly mayBeEmpty: boolean
  readonly hasString: boolean
  readonly split: boolean
}

const literal = (text: string): Edges => ({
  startsToken: /^\S/u.test(text),
  endsToken: /\S$/u.test(text),
  mayBeEmpty: text.length === 0,
  hasString: true,
  split: false,
})

const unknownValue: Edges = {
  startsToken: true,
  endsToken: true,
  mayBeEmpty: true,
  hasString: false,
  split: false,
}

const concatenate = (left: Edges, right: Edges): Edges => ({
  startsToken: left.startsToken || (left.mayBeEmpty && right.startsToken),
  endsToken: right.endsToken || (right.mayBeEmpty && left.endsToken),
  mayBeEmpty: left.mayBeEmpty && right.mayBeEmpty,
  hasString: left.hasString || right.hasString,
  split:
    left.split ||
    right.split ||
    ((left.hasString || right.hasString) &&
      left.endsToken &&
      right.startsToken),
})

const alternatives = (left: Edges, right: Edges): Edges => ({
  startsToken: left.startsToken || right.startsToken,
  endsToken: left.endsToken || right.endsToken,
  mayBeEmpty: left.mayBeEmpty || right.mayBeEmpty,
  hasString: left.hasString || right.hasString,
  split: left.split || right.split,
})

const edges = (node: ESTree.Node): Edges => {
  const value = unwrapExpression(node)
  const text = staticString(value)
  if (text !== undefined) {
    return literal(text)
  }
  switch (value.type) {
    case "TemplateLiteral": {
      let result = literal("")
      for (const [index, quasi] of value.quasis.entries()) {
        result = concatenate(
          result,
          literal(quasi.value.cooked ?? quasi.value.raw)
        )
        const expression = value.expressions[index]
        if (expression !== undefined) {
          result = concatenate(result, edges(expression))
        }
      }
      return result
    }
    case "BinaryExpression":
      return value.operator === "+"
        ? concatenate(edges(value.left), edges(value.right))
        : unknownValue
    case "ConditionalExpression":
      return alternatives(edges(value.consequent), edges(value.alternate))
    case "LogicalExpression":
      return alternatives(
        value.operator === "&&" ? literal("") : edges(value.left),
        edges(value.right)
      )
    default:
      return unknownValue
  }
}

/** Only follow expressions that supply a class, skipping conditions and object flag values. */
const classParts = (
  context: Context,
  value: ESTree.Node
): ReadonlyArray<ESTree.Node> => {
  switch (value.type) {
    case "Identifier": {
      const init = constInitializer(context, value)
      return init === undefined ? [] : [init]
    }
    case "ConditionalExpression":
      return [value.consequent, value.alternate]
    case "LogicalExpression":
      return value.operator === "&&" ? [value.right] : [value.left, value.right]
    case "CallExpression":
      return value.callee.type === "MemberExpression" &&
        memberName(value.callee) === "join"
        ? [value.callee.object]
        : []
    case "ArrayExpression":
      return value.elements.filter((element) => element !== null)
    case "ObjectExpression":
      return value.properties.flatMap((property) =>
        property.type === "Property" && property.computed ? [property.key] : []
      )
    case "SpreadElement":
      return [value.argument]
    default:
      return []
  }
}

export const requireStaticClasses: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require complete Tailwind class names instead of interpolating or concatenating parts of a class.",
    },
    schema: [],
    messages: {
      splitClass:
        "Choose between complete class names such as `bg-red-500` and `bg-blue-500` so Tailwind can detect them in the source.",
    },
  },
  createOnce(context) {
    const seen = new Set<ESTree.Node>()
    const check = (node: ESTree.Node): void => {
      const value = unwrapExpression(node)
      if (seen.has(value)) {
        return
      }
      seen.add(value)
      if (
        value.type === "BinaryExpression" ||
        value.type === "TemplateLiteral"
      ) {
        if (edges(value).split) {
          context.report({ node: value, messageId: "splitClass" })
        }
        return
      }
      for (const part of classParts(context, value)) {
        check(part)
      }
    }
    return {
      before() {
        seen.clear()
        const { text } = context.sourceCode
        return text.includes("${") || text.includes("+")
      },
      JSXAttribute(node) {
        if (
          CLASS_ATTRIBUTE.test(attributeName(node)) &&
          node.value?.type === "JSXExpressionContainer"
        ) {
          check(node.value.expression)
        }
      },
      VariableDeclarator(node) {
        if (
          node.id.type === "Identifier" &&
          (CLASS_BINDING.test(node.id.name) ||
            /^(?:classes|classNames?)$/u.test(node.id.name)) &&
          node.init !== null
        ) {
          check(node.init)
        }
      },
      CallExpression(node) {
        if (isClassBuilderCall(context, node)) {
          for (const argument of node.arguments) {
            check(argument)
          }
        }
      },
    }
  },
})
