import type { Context, ESTree } from "@oxlint/plugins"

import { memberName, unwrapChain } from "../../../lib/ast.ts"
import { importedMember } from "../../../lib/imports.ts"
import { constInitializer, isUnshadowedGlobal } from "../../../lib/scope.ts"
import { VITEST_SOURCES } from "./test-files.ts"

/** Follow short local aliases without recursing through cyclic declarations. */
export const localValue = (
  context: Context,
  node: ESTree.Node
): ESTree.Node => {
  let value = unwrapChain(node)
  for (let depth = 0; depth < 3 && value.type === "Identifier"; depth += 1) {
    const init = constInitializer(context, value)
    if (init === undefined) {
      break
    }
    value = unwrapChain(init)
  }
  return value
}

export const vitestName = (
  context: Context,
  node: ESTree.Node
): string | undefined => {
  const value = localValue(context, node)
  return value.type === "Identifier" && isUnshadowedGlobal(context, value)
    ? value.name
    : importedMember(context, value, VITEST_SOURCES)
}

/** A method on Vitest's utility object, including the full `vitest` spelling. */
export const viMethod = (
  context: Context,
  node: ESTree.Node
): string | undefined => {
  const value = localValue(context, node)
  if (value.type !== "MemberExpression") {
    return undefined
  }
  const name = vitestName(context, value.object)
  return name === "vi" || name === "vitest" ? memberName(value) : undefined
}
