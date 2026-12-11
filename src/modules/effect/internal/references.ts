import type { Context, ESTree, Variable } from "@oxlint/plugins"

import { contains, isNode } from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import type { EffectRef } from "../../../lib/effect-imports.ts"
import { variableOf } from "../../../lib/scope.ts"

export const firstParameterVariables = (
  context: Context,
  fn: FunctionNode
): ReadonlyArray<Variable> => {
  const [first] = fn.params
  return first === undefined
    ? []
    : context.sourceCode
        .getDeclaredVariables(fn)
        .filter((variable) =>
          variable.identifiers.some((identifier) => contains(first, identifier))
        )
}

export const ignoresFirstParameter = (
  context: Context,
  fn: FunctionNode
): boolean => {
  if (fn.params.length === 0) {
    return true
  }
  const declared = firstParameterVariables(context, fn)
  return (
    declared.length > 0 &&
    declared.every((variable) =>
      variable.references.every((reference) => !reference.isRead())
    )
  )
}

export const descendants = function* (
  node: ESTree.Node
): Generator<ESTree.Node> {
  for (const [key, value] of Object.entries(node)) {
    if (key === "parent") {
      continue
    }
    for (const child of Array.isArray(value) ? value : [value]) {
      if (isNode(child)) {
        yield child
        yield* descendants(child)
      }
    }
  }
}

export const referencedEffectMember = (
  context: Context,
  node: ESTree.Node
): EffectRef | undefined => {
  if (
    node.type === "Identifier" &&
    (node.parent.type === "ExportSpecifier" ||
      variableOf(context, node)?.references.some(
        (reference) => reference.identifier === node
      ) !== true)
  ) {
    return undefined
  }
  return effectRef(context, node)
}
