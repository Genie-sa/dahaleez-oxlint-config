import type { ESTree } from "@oxlint/plugins"

import { isFunctionNode, unwrapExpression, walk } from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"

/** Every value the function itself returns: its expression body, or each `return x` outside nested functions. */
export const returnedValues = (
  fn: FunctionNode
): ReadonlyArray<ESTree.Expression> => {
  const { body } = fn
  if (body === null) {
    return []
  }
  if (body.type !== "BlockStatement") {
    return [unwrapExpression(body)]
  }
  const values: Array<ESTree.Expression> = []
  walk(body, (node) => {
    if (node.type === "ReturnStatement" && node.argument !== null) {
      values.push(unwrapExpression(node.argument))
    }
    return node === body || !isFunctionNode(node)
  })
  return values
}

const isJsx = (node: ESTree.Node): boolean => {
  const value = unwrapExpression(node)
  switch (value.type) {
    case "JSXElement":
    case "JSXFragment":
      return true
    case "ConditionalExpression":
      return isJsx(value.consequent) || isJsx(value.alternate)
    case "LogicalExpression":
      return isJsx(value.left) || isJsx(value.right)
    default:
      return false
  }
}

/** A component: some returned value is JSX, directly or as a branch of `?:`, `&&`, `||` or `??`. */
export const returnsJsx = (fn: FunctionNode): boolean =>
  returnedValues(fn).some((value) => isJsx(value))
