import type { Context, ESTree, Scope, Variable } from "@oxlint/plugins"

import { isFunctionNode, unwrapChain, unwrapExpression } from "./ast.ts"
import type { FunctionNode } from "./ast.ts"

type NamedNode = ESTree.Node & { readonly name: string }

export const variableOf = (
  context: Context,
  identifier: NamedNode
): Variable | undefined => {
  for (
    let scope: Scope | null = context.sourceCode.getScope(identifier);
    scope !== null;
    scope = scope.upper
  ) {
    const variable = scope.set.get(identifier.name)
    if (variable !== undefined) {
      return variable
    }
  }
  return undefined
}

export const isUnshadowedGlobal = (
  context: Context,
  identifier: NamedNode
): boolean => (variableOf(context, identifier)?.defs.length ?? 0) === 0

/** `node` is the global `name` itself, through TypeScript-only wrappers: `fetch`, `Promise`, `console`. */
export const isGlobalNamed = (
  context: Context,
  node: ESTree.Node,
  name: string
): boolean => {
  const unwrapped = unwrapExpression(node)
  return (
    unwrapped.type === "Identifier" &&
    unwrapped.name === name &&
    isUnshadowedGlobal(context, unwrapped)
  )
}

/** The initializer of `variable`'s one declaration when that is `const name = …`. */
export const constInitializerOf = (
  variable: Variable
): ESTree.Expression | undefined => {
  const [definition, ...rest] = variable.defs
  const declarator = definition?.node
  return rest.length === 0 &&
    definition?.type === "Variable" &&
    declarator?.type === "VariableDeclarator" &&
    declarator.id.type === "Identifier" &&
    declarator.parent.type === "VariableDeclaration" &&
    declarator.parent.kind === "const"
    ? (declarator.init ?? undefined)
    : undefined
}

export const constInitializer = (
  context: Context,
  identifier: NamedNode
): ESTree.Expression | undefined => {
  const variable = variableOf(context, identifier)
  return variable === undefined ? undefined : constInitializerOf(variable)
}

/** What `node` evaluates to, one `const` deep: the initializer when `node` names a same-file `const`, else `node`. */
export const constValue = <Input extends ESTree.Node>(
  context: Context,
  node: Input
): Input | ESTree.Expression => {
  if (node.type !== "Identifier") {
    return node
  }
  const variable = variableOf(context, node)
  return (
    (variable === undefined ? undefined : constInitializerOf(variable)) ?? node
  )
}

/** Resolve an inline callback, a local const function or a function declaration at its use site. */
export const functionOf = (
  context: Context,
  node: ESTree.Node
): FunctionNode | undefined => {
  const value = unwrapChain(constValue(context, unwrapChain(node)))
  if (isFunctionNode(value)) {
    return value
  }
  const declaration =
    value.type === "Identifier"
      ? variableOf(context, value)?.defs[0]?.node
      : undefined
  return declaration?.type === "FunctionDeclaration" ? declaration : undefined
}

export const isReassigned = (variable: Variable): boolean =>
  variable.references.some(
    (reference) => reference.isWrite() && !reference.init
  )
