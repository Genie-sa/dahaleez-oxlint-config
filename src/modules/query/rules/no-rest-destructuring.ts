import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { propertyNamed, unwrapExpression } from "../../../lib/ast.ts"
import { constValue } from "../../../lib/scope.ts"
import {
  QUERIES_HOOKS,
  tanstackExport,
  TRACKED_QUERY_HOOKS,
} from "../internal/tanstack.ts"

const valueOf = (context: Context, node: ESTree.Node): ESTree.Node =>
  unwrapExpression(constValue(context, unwrapExpression(node)))

const isTrackedResult = (
  context: Context,
  source: ESTree.Node,
  array: boolean
): boolean => {
  const value = valueOf(context, source)
  if (!array && value.type === "MemberExpression" && value.computed) {
    return isTrackedResult(context, value.object, true)
  }
  if (value.type !== "CallExpression") {
    return false
  }
  const hook = tanstackExport(context, value.callee) ?? ""
  if (!array) {
    return TRACKED_QUERY_HOOKS.has(hook)
  }
  const [options] = value.arguments
  return (
    QUERIES_HOOKS.has(hook) &&
    (options === undefined ||
      propertyNamed(valueOf(context, options), "combine") === undefined)
  )
}

export const noRestDestructuring: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow object rest destructuring of tracked TanStack Query results.",
    },
    schema: [],
    messages: {
      rest: "Destructure only the query fields you read. Object rest reads every tracked field and can trigger extra renders.",
    },
  },
  createOnce(context) {
    return {
      before() {
        const { text } = context.sourceCode
        return text.includes("...") && text.includes("@tanstack/")
      },
      RestElement(node) {
        const pattern = node.parent
        if (pattern.type !== "ObjectPattern") {
          return
        }
        const container =
          pattern.parent.type === "AssignmentPattern"
            ? pattern.parent.parent
            : pattern.parent
        const array = container.type === "ArrayPattern"
        const owner = array ? container.parent : container
        if (
          owner.type !== "VariableDeclarator" &&
          owner.type !== "AssignmentExpression"
        ) {
          return
        }
        const source =
          owner.type === "VariableDeclarator" ? owner.init : owner.right
        if (source !== null && isTrackedResult(context, source, array)) {
          context.report({ node, messageId: "rest" })
        }
      },
    }
  },
})
