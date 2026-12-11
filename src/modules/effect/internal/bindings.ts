import type { Context, ESTree } from "@oxlint/plugins"

import { unwrapExpression } from "../../../lib/ast.ts"
import { constInitializer } from "../../../lib/scope.ts"

/**
 * The value an expression holds when a `const` binds it, through type-only wrappers; any other expression is
 * returned unwrapped. `seen` stops a self-referential chain.
 */
export const resolveConst = (
  context: Context,
  expression: ESTree.Node,
  seen: ReadonlySet<ESTree.Node> = new Set()
): ESTree.Node => {
  const node = unwrapExpression(expression)
  const init =
    node.type === "Identifier" && !seen.has(node)
      ? constInitializer(context, node)
      : undefined
  return init === undefined
    ? node
    : resolveConst(context, init, new Set([...seen, node]))
}
