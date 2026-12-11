import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import {
  contains,
  isFunctionNode,
  propertyNamed,
  staticString,
  unwrapExpression,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { constValue } from "../../../lib/scope.ts"
import {
  queryFunctions,
  queryOptionObjects,
  tanstackExport,
} from "../internal/tanstack.ts"

const TYPE_POSITIONS: ReadonlySet<string> = new Set([
  "TSTypeReference",
  "TSQualifiedName",
  "TSTypeQuery",
])

const keyArray = (
  context: Context,
  value: ESTree.Node
): ESTree.ArrayExpression | undefined => {
  const resolved = unwrapExpression(
    constValue(context, unwrapExpression(value))
  )
  return resolved.type === "ArrayExpression" ? resolved : undefined
}

/** `load()`, `api.get()`, `load?.()`: the identifier is called, or is the object a called member hangs off. */
const isCalled = (identifier: ESTree.Node): boolean => {
  let current = identifier
  while (
    (current.parent?.type === "MemberExpression" &&
      current.parent.object === current) ||
    current.parent?.type === "ChainExpression"
  ) {
    current = current.parent
  }
  return (
    current.parent?.type === "CallExpression" &&
    current.parent.callee === current
  )
}

const isConstant = (declarator: ESTree.VariableDeclarator): boolean => {
  const { init } = declarator
  if (
    init === null ||
    declarator.parent.type !== "VariableDeclaration" ||
    declarator.parent.kind !== "const"
  ) {
    return false
  }
  const value = unwrapExpression(init)
  return (
    staticString(value) !== undefined ||
    (value.type === "Literal" &&
      (typeof value.value === "number" || typeof value.value === "boolean"))
  )
}

/** A function, a same-every-render constant, or the client from `useQueryClient()`: none is a key part. */
const isNeverKeyed = (context: Context, variable: Variable): boolean =>
  variable.defs.some(({ type, node }) => {
    if (type === "FunctionName" || type === "ClassName") {
      return true
    }
    if (node.type !== "VariableDeclarator" || node.init === null) {
      return false
    }
    const init = unwrapExpression(node.init)
    return (
      isFunctionNode(init) ||
      isConstant(node) ||
      (init.type === "CallExpression" &&
        tanstackExport(context, init.callee) === "useQueryClient")
    )
  })

/** Variables `fn` reads from the function around it, leaving out module scope, imports, functions and type names. */
const closedOver = (
  context: Context,
  fn: FunctionNode
): ReadonlySet<Variable> => {
  const variables = new Set<Variable>()
  for (const reference of context.sourceCode.getScope(fn).through) {
    const variable = reference.resolved
    const { identifier } = reference
    if (
      variable?.scope.variableScope.type === "function" &&
      reference.isRead() &&
      !isCalled(identifier) &&
      !TYPE_POSITIONS.has(identifier.parent.type) &&
      !isNeverKeyed(context, variable)
    ) {
      variables.add(variable)
    }
  }
  return variables
}

export const exhaustiveKey: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require every value a `queryFn` reads from the function around it in that query's `queryKey` array.",
    },
    schema: [],
    messages: {
      missingKey:
        "Add `{{name}}` to this `queryKey`; the `queryFn` reads it. The cache keeps one entry per key, so without it every `{{name}}` shares one result and changing it never refetches.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("queryFn")
      },
      CallExpression(node) {
        for (const options of queryOptionObjects(context, node, {
          factories: true,
        })) {
          const keyProperty = propertyNamed(options, "queryKey")
          const key =
            keyProperty === undefined
              ? undefined
              : keyArray(context, keyProperty.value)
          if (key === undefined) {
            continue
          }
          const missing = new Set<Variable>()
          for (const fn of queryFunctions(
            propertyNamed(options, "queryFn")?.value
          )) {
            for (const variable of closedOver(context, fn)) {
              if (
                !variable.references.some(({ identifier }) =>
                  contains(key, identifier)
                )
              ) {
                missing.add(variable)
              }
            }
          }
          for (const { name } of missing) {
            context.report({
              node: key,
              messageId: "missingKey",
              data: { name },
            })
          }
        }
      },
    }
  },
})
