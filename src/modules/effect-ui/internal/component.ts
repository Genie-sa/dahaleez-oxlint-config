import type { Context, ESTree } from "@oxlint/plugins"

import { memberName, propertyNamed, unwrapChain } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import type { EffectRef } from "../../../lib/effect-imports.ts"
import { importOf } from "../../../lib/imports.ts"
import type { TsrsServices } from "../../../lib/tsrs.ts"
import { resolveConst } from "../../effect/internal/bindings.ts"

export const uiRef = (
  context: Context,
  node: ESTree.Node
): EffectRef | undefined => {
  const callee = unwrapChain(node)
  let root: ESTree.Node = callee
  while (root.type === "MemberExpression") {
    root = root.object
  }
  const source =
    root.type === "Identifier" ? importOf(context, root)?.source : undefined
  return source === "effect/ui" || source?.startsWith("effect/ui/") === true
    ? effectRef(context, callee)
    : undefined
}

export const isDefinition = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const ref = uiRef(context, call.callee)
  return (
    (ref?.module === "Html" && ref.member === "component") ||
    (ref?.module === "Component" && ref.member === "define")
  )
}

export interface Candidate {
  readonly property: ESTree.Node
  readonly value: ESTree.Node
}

export const resolvedInputs = (
  services: TsrsServices | undefined,
  pending: ReadonlyArray<Candidate>,
  module: "View" | "Component"
): ReadonlyArray<ESTree.Node> => {
  const symbols = services?.run((file) =>
    file.symbolsOf(pending.map(({ property }) => property))
  )
  const declaration =
    module === "Component"
      ? /\/effect\/(?:dist|src)\/ui\/Component(?:\.d)?\.ts$/iu
      : /\/effect\/(?:dist|src)\/ui\/(?:View|html\/Html)(?:\.d)?\.ts$/iu
  return pending.flatMap(({ value }, index) =>
    symbols?.[index]?.declarations.some(({ path }) =>
      declaration.test(path.replaceAll("\\", "/"))
    ) === true
      ? [value]
      : []
  )
}

interface DefinitionInputs {
  reset(): void
  readonly collect: (call: ESTree.CallExpression) => void
  values(services: () => TsrsServices | undefined): ReadonlySet<ESTree.Node>
}

/** Local definitions resolve by import. For definitions in other files, check the method's declaration in one batch. */
export const definitionInputs = (
  context: Context,
  field: "view" | "update"
): DefinitionInputs => {
  const local = new Set<ESTree.Node>()
  const pending: Array<Candidate> = []
  return {
    reset() {
      local.clear()
      pending.length = 0
    },
    collect(call: ESTree.CallExpression) {
      const callee = unwrapChain(call.callee)
      const [first] = call.arguments
      if (callee.type !== "MemberExpression" || first === undefined) {
        return
      }
      const method = memberName(callee)
      let input: ESTree.Node | undefined
      if (method === field || (field === "view" && method === "fragment")) {
        input = first
      } else if (
        method === "make" ||
        (field === "update" && method === "logic")
      ) {
        input = propertyNamed(resolveConst(context, first), field)?.value
      }
      if (input === undefined) {
        return
      }
      const value = resolveConst(context, input)
      const owner = resolveConst(context, callee.object)
      if (owner.type === "CallExpression" && isDefinition(context, owner)) {
        local.add(value)
      } else {
        pending.push({ property: callee.property, value })
      }
    },
    values(services: () => TsrsServices | undefined) {
      if (pending.length > 0) {
        for (const value of resolvedInputs(services(), pending, "Component")) {
          local.add(value)
        }
      }
      return local
    },
  }
}
