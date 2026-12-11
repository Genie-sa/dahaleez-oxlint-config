import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import {
  nearestFunction,
  staticMemberName,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { isEffectSource } from "../../../lib/effect-imports.ts"
import { importsFrom } from "../../../lib/imports.ts"
import { isGlobalNamed, isReassigned, variableOf } from "../../../lib/scope.ts"

type ContainerKind = "array" | "object" | "Map" | "Set" | "WeakMap" | "WeakSet"

const ARRAY_MUTATORS: ReadonlySet<string> = new Set([
  "copyWithin",
  "fill",
  "pop",
  "push",
  "reverse",
  "shift",
  "sort",
  "splice",
  "unshift",
])
const MUTATORS_OF: Readonly<Record<ContainerKind, ReadonlySet<string>>> = {
  array: ARRAY_MUTATORS,
  object: new Set(),
  Map: new Set(["clear", "delete", "set"]),
  Set: new Set(["add", "clear", "delete"]),
  WeakMap: new Set(["delete", "set"]),
  WeakSet: new Set(["add", "delete"]),
}
const ANY_MUTATOR: ReadonlySet<string> = new Set(
  Object.values(MUTATORS_OF).flatMap((names) => [...names])
)
const COLLECTIONS: ReadonlyArray<ContainerKind> = [
  "Map",
  "Set",
  "WeakMap",
  "WeakSet",
]
const ARRAY_FACTORIES: ReadonlySet<string> = new Set(["from", "of"])
const LAZY_ASSIGNMENTS: ReadonlySet<string> = new Set(["??=", "||="])

const isModuleLevel = (declaration: ESTree.VariableDeclaration): boolean => {
  const { parent } = declaration
  return (
    parent.type === "Program" ||
    (parent.type === "ExportNamedDeclaration" &&
      parent.parent.type === "Program")
  )
}

const isGlobalMember = (
  context: Context,
  node: ESTree.Node,
  object: string,
  members: ReadonlySet<string>
): boolean =>
  node.type === "MemberExpression" &&
  isGlobalNamed(context, node.object, object) &&
  members.has(staticMemberName(node) ?? "")

const containerKind = (
  context: Context,
  node: ESTree.Expression | null
): ContainerKind | undefined => {
  if (node === null) {
    return undefined
  }
  const init = unwrapExpression(node)
  if (init.type === "ArrayExpression") {
    return "array"
  }
  if (init.type === "ObjectExpression") {
    return "object"
  }
  if (init.type === "NewExpression") {
    return isGlobalNamed(context, init.callee, "Array")
      ? "array"
      : COLLECTIONS.find((name) => isGlobalNamed(context, init.callee, name))
  }
  if (init.type !== "CallExpression") {
    return undefined
  }
  if (isGlobalMember(context, init.callee, "Array", ARRAY_FACTORIES)) {
    return "array"
  }
  return isGlobalMember(context, init.callee, "Object", new Set(["create"]))
    ? "object"
    : undefined
}

const isObjectAssignTarget = (context: Context, node: ESTree.Node): boolean => {
  const call = node.parent
  return (
    call?.type === "CallExpression" &&
    call.arguments[0] === node &&
    isGlobalMember(context, call.callee, "Object", new Set(["assign"]))
  )
}

/** The binding is written through: `x.k = v`, `x.a.b++`, `delete x[k]`, `x.push(v)`, `x.items.push(v)`, `Object.assign(x, v)`. */
const mutatesBinding = (
  context: Context,
  identifier: ESTree.Node,
  kind: ContainerKind
): boolean => {
  let outer: ESTree.Node = identifier
  let depth = 0
  while (
    outer.parent?.type === "MemberExpression" &&
    outer.parent.object === outer
  ) {
    outer = outer.parent
    depth += 1
  }
  if (isObjectAssignTarget(context, outer)) {
    return true
  }
  if (depth === 0) {
    return false
  }
  const use = outer.parent
  if (use?.type === "CallExpression") {
    const mutators = depth === 1 ? MUTATORS_OF[kind] : ANY_MUTATOR
    return use.callee === outer && mutators.has(staticMemberName(outer) ?? "")
  }
  return (
    (use?.type === "AssignmentExpression" && use.left === outer) ||
    (use?.type === "UpdateExpression" && use.argument === outer) ||
    (use?.type === "UnaryExpression" && use.operator === "delete")
  )
}

const mutatedInFunction = (
  context: Context,
  variable: Variable,
  kind: ContainerKind
): boolean =>
  variable.references.some(
    ({ identifier }) =>
      nearestFunction(identifier) !== undefined &&
      mutatesBinding(context, identifier, kind)
  )

const isModuleBinding = (
  context: Context,
  identifier: ESTree.Node & { readonly name: string }
): boolean => {
  const variable = variableOf(context, identifier)
  return (
    variable !== undefined &&
    variable.defs.length > 0 &&
    (variable.scope.type === "module" || variable.scope.type === "global")
  )
}

export const noModuleLevelMutableState: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow module-level mutable state in Effect code: reassigned `let`/`var` bindings, lazy singletons and module containers written from functions.",
    },
    schema: [],
    messages: {
      moduleLet:
        "This module-level `{{binding}}` is reassigned, which makes it shared mutable state; hold the value in a `Ref` owned by a layer.",
      moduleMutation:
        "This module-level `{{kind}}` is mutated at runtime; move it into a layer (`Ref`, `Cache`, `FiberMap`).",
      lazySingleton:
        "Lazy module singletons bypass layer lifetimes; build the value once in a layer and read it from the service.",
      moduleReassignment:
        "A function reassigns this module-level binding; hold the value in a `Ref` owned by a layer.",
    },
  },
  createOnce(context) {
    const reportReassignment = (
      node: ESTree.Node,
      target: ESTree.Node,
      lazy: boolean
    ): void => {
      if (
        target.type === "Identifier" &&
        nearestFunction(node) !== undefined &&
        isModuleBinding(context, target)
      ) {
        context.report({
          node,
          messageId: lazy ? "lazySingleton" : "moduleReassignment",
        })
      }
    }
    return {
      before: () => importsFrom(context.sourceCode.ast, isEffectSource),
      VariableDeclaration(node) {
        if (!isModuleLevel(node)) {
          return
        }
        for (const declarator of node.declarations) {
          const variables = context.sourceCode.getDeclaredVariables(declarator)
          if (
            node.kind !== "const" &&
            variables.some((variable) => isReassigned(variable))
          ) {
            context.report({
              node: declarator,
              messageId: "moduleLet",
              data: { binding: node.kind },
            })
            continue
          }
          const kind = containerKind(context, declarator.init)
          if (
            kind !== undefined &&
            variables.some((variable) =>
              mutatedInFunction(context, variable, kind)
            )
          ) {
            context.report({
              node: declarator,
              messageId: "moduleMutation",
              data: { kind },
            })
          }
        }
      },
      AssignmentExpression(node) {
        reportReassignment(node, node.left, LAZY_ASSIGNMENTS.has(node.operator))
      },
      UpdateExpression(node) {
        reportReassignment(node, node.argument, false)
      },
    }
  },
})
