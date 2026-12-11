import type { Context, ESTree } from "@oxlint/plugins"

import { memberName } from "../../../lib/ast.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"

/** `node` reads `method` off the global `Reflect`: `Reflect.get`, `Reflect["get"]`, `Reflect?.get`. */
export const isReflectMember = (
  context: Context,
  node: ESTree.MemberExpression,
  method: string
): boolean =>
  memberName(node) === method && isGlobalNamed(context, node.object, "Reflect")
