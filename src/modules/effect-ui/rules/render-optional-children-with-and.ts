import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  memberName,
  nearestFunction,
  unwrapChain,
  walk,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { functionOf, isGlobalNamed, variableOf } from "../../../lib/scope.ts"
import { tsrsServices } from "../../../lib/tsrs.ts"
import type { Candidate } from "../internal/component.ts"
import { definitionInputs, resolvedInputs } from "../internal/component.ts"

const isEmpty = (context: Context, branch: ESTree.Node): boolean => {
  const value = unwrapChain(branch)
  return (
    (value.type === "Literal" &&
      (value.value === null || value.value === false)) ||
    isGlobalNamed(context, value, "undefined")
  )
}

/** Follow the element builder back through chains such as h.div.class(...).children(...). */
const usesHelper = (
  context: Context,
  receiver: ESTree.Node,
  view: FunctionNode
): boolean => {
  const [helper] = view.params
  let root = unwrapChain(receiver)
  while (root.type === "MemberExpression" || root.type === "CallExpression") {
    root = unwrapChain(
      root.type === "CallExpression" ? root.callee : root.object
    )
  }
  return (
    helper?.type === "Identifier" &&
    root.type === "Identifier" &&
    root.name === helper.name &&
    variableOf(context, root) === variableOf(context, helper)
  )
}

export const renderOptionalChildrenWithAnd: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Use `&&` for optional children in Effect UI views, fragments and `.children()` calls when exactly one ternary branch is `null`, `undefined` or `false`.",
    },
    schema: [],
    messages: {
      optional:
        "Render this child with `condition && child`. Use a boolean condition and negate it when the first branch is empty.",
    },
  },
  createOnce(context) {
    const inputs = definitionInputs(context, "view")
    const children: Array<Candidate> = []
    const found = new Set<ESTree.ConditionalExpression>()

    const checkChild = (node: ESTree.Node): void => {
      const value = unwrapChain(node)
      if (value.type === "ArrayExpression") {
        for (const item of value.elements) {
          if (item !== null) {
            checkChild(item)
          }
        }
      } else if (
        value.type === "ConditionalExpression" &&
        isEmpty(context, value.consequent) !== isEmpty(context, value.alternate)
      ) {
        found.add(value)
      }
    }

    const inspectView = (view: FunctionNode): void => {
      if (view.body === null) {
        return
      }
      checkChild(view.body)
      walk(view.body, (node) => {
        if (
          node.type === "ReturnStatement" &&
          node.argument !== null &&
          nearestFunction(node) === view
        ) {
          checkChild(node.argument)
        }
        if (
          node.type === "CallExpression" &&
          node.callee.type === "MemberExpression" &&
          memberName(node.callee) === "children" &&
          usesHelper(context, node.callee.object, view)
        ) {
          for (const child of node.arguments) {
            checkChild(child)
          }
        }
        return undefined
      })
    }
    return {
      before() {
        inputs.reset()
        children.length = 0
        found.clear()
        return context.sourceCode.text.includes("?")
      },
      CallExpression(node) {
        inputs.collect(node)
        const callee = unwrapChain(node.callee)
        if (
          callee.type !== "MemberExpression" ||
          memberName(callee) !== "children"
        ) {
          return
        }
        for (const argument of node.arguments) {
          const value = unwrapChain(argument)
          if (
            value.type === "ConditionalExpression" ||
            value.type === "ArrayExpression"
          ) {
            children.push({ property: callee.property, value })
          }
        }
      },
      "Program:exit"() {
        for (const input of inputs.values(() => tsrsServices(context))) {
          const view = functionOf(context, input)
          if (view !== undefined) {
            inspectView(view)
          }
        }
        if (children.length > 0) {
          for (const child of resolvedInputs(
            tsrsServices(context),
            children,
            "View"
          )) {
            checkChild(child)
          }
        }
        for (const node of found) {
          context.report({ node, messageId: "optional" })
        }
      },
    }
  },
})
