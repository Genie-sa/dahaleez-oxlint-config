import type { Context, ESTree } from "@oxlint/plugins"

import { staticMemberName, unwrapChain } from "../../../lib/ast.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"

const GLOBAL_OBJECTS: ReadonlyArray<string> = ["globalThis", "window", "self"]

/** A call of the global `fetch`: `fetch(…)`, `globalThis.fetch(…)`, `window.fetch(…)`. A local or imported `fetch` is not it. */
export const isGlobalFetch = (context: Context, node: ESTree.Node): boolean => {
  if (node.type !== "CallExpression") {
    return false
  }
  const callee = unwrapChain(node.callee)
  if (callee.type !== "MemberExpression") {
    return isGlobalNamed(context, callee, "fetch")
  }
  return (
    staticMemberName(callee) === "fetch" &&
    GLOBAL_OBJECTS.some((name) => isGlobalNamed(context, callee.object, name))
  )
}
