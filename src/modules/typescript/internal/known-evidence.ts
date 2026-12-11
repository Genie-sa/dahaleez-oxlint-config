import type { Context, ESTree, Variable } from "@oxlint/plugins"

import {
  functionName,
  isFunctionNode,
  keyName,
  unwrapExpression,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import {
  constInitializerOf,
  isReassigned,
  variableOf,
} from "../../../lib/scope.ts"
import type { TypeScope } from "./alias-substitution.ts"
import { isUnsafeDictionaryValue } from "./dictionary-types.ts"
import { parameterAnnotation, parameterIdentifier } from "./signatures.ts"

/** A value whose shape the syntax alone establishes: a literal, an object or array, a function, a class or a `new`. */
const isKnownBySyntax = (expression: ESTree.Expression): boolean => {
  const value = unwrapExpression(expression)
  switch (value.type) {
    case "ObjectExpression":
    case "ArrayExpression":
    case "ClassExpression":
    case "NewExpression":
    case "Literal":
    case "TemplateLiteral":
    case "UnaryExpression":
      return true
    default:
      return isFunctionNode(value)
  }
}

const stableInitializer = (
  context: Context,
  identifier: ESTree.IdentifierReference
):
  | { readonly variable: Variable; readonly init: ESTree.Expression }
  | undefined => {
  const variable = variableOf(context, identifier)
  const init = variable === undefined ? undefined : constInitializerOf(variable)
  return variable === undefined || init === undefined || isReassigned(variable)
    ? undefined
    : { variable, init }
}

/** Whether `expression` is known by syntax, directly or through a chain of `const` bindings. */
export const hasKnownEvidence = (
  context: Context,
  expression: ESTree.Expression,
  seen: ReadonlySet<Variable> = new Set()
): boolean => {
  if (isKnownBySyntax(expression)) {
    return true
  }
  const value = unwrapExpression(expression)
  if (value.type !== "Identifier") {
    return false
  }
  const stable = stableInitializer(context, value)
  return (
    stable !== undefined &&
    !seen.has(stable.variable) &&
    hasKnownEvidence(context, stable.init, new Set([...seen, stable.variable]))
  )
}

export const isEmptyObjectLiteral = (
  expression: ESTree.Expression
): boolean => {
  const value = unwrapExpression(expression)
  return value.type === "ObjectExpression" && value.properties.length === 0
}

/** A function with a body, or a `declare function` that only states its signature. */
const isSignedFunction = (
  node: ESTree.Node | null | undefined
): node is FunctionNode =>
  node?.type === "TSDeclareFunction" || isFunctionNode(node)

/** The function a call invokes when it is declared or bound to a `const` in this file. */
export const localFunctionOf = (
  context: Context,
  callee: ESTree.Expression
): FunctionNode | undefined => {
  const value = unwrapExpression(callee)
  if (isFunctionNode(value)) {
    return value
  }
  if (value.type !== "Identifier") {
    return undefined
  }
  const variable = variableOf(context, value)
  const [definition, ...rest] = variable?.defs ?? []
  if (definition === undefined || rest.length > 0) {
    return undefined
  }
  if (definition.type === "FunctionName" && isSignedFunction(definition.node)) {
    return definition.node
  }
  const init = variable === undefined ? undefined : constInitializerOf(variable)
  const target = init === undefined ? undefined : unwrapExpression(init)
  return isFunctionNode(target) ? target : undefined
}

const declaredAnnotation = (variable: Variable): ESTree.TSType | undefined => {
  const [definition, ...rest] = variable.defs
  if (definition === undefined || rest.length > 0) {
    return undefined
  }
  const { node } = definition
  if (node.type === "VariableDeclarator" && node.id.type === "Identifier") {
    return node.id.typeAnnotation?.typeAnnotation
  }
  if (definition.type !== "Parameter" || !isFunctionNode(node)) {
    return undefined
  }
  const parameter = node.params.find(
    (candidate) => parameterIdentifier(candidate)?.name === variable.name
  )
  return parameter === undefined
    ? undefined
    : parameterAnnotation(parameter)?.typeAnnotation
}

const isInformative = (type: ESTree.TSType, scope: TypeScope): boolean =>
  !isUnsafeDictionaryValue(type, scope)

/** Whether an argument already carries a precise type: by syntax, a precise assertion or annotation, or a local function's declared return. */
export const hasKnownArgumentEvidence = (
  context: Context,
  expression: ESTree.Expression,
  scope: TypeScope,
  seen: ReadonlySet<Variable> = new Set()
): boolean => {
  switch (expression.type) {
    case "TSNonNullExpression":
    case "TSSatisfiesExpression":
      return hasKnownArgumentEvidence(
        context,
        expression.expression,
        scope,
        seen
      )
    case "TSAsExpression":
    case "TSTypeAssertion":
      return isInformative(expression.typeAnnotation, scope)
    case "CallExpression": {
      const returned = localFunctionOf(context, expression.callee)?.returnType
      return (
        returned !== null &&
        returned !== undefined &&
        isInformative(returned.typeAnnotation, scope)
      )
    }
    case "Identifier":
      break
    default:
      return isKnownBySyntax(expression)
  }
  const variable = variableOf(context, expression)
  if (variable === undefined || seen.has(variable)) {
    return false
  }
  const annotation = declaredAnnotation(variable)
  if (annotation !== undefined) {
    return isInformative(annotation, scope)
  }
  const stable = stableInitializer(context, expression)
  return (
    stable !== undefined &&
    hasKnownArgumentEvidence(
      context,
      stable.init,
      scope,
      new Set([...seen, variable])
    )
  )
}

/** How a message names the function that owns a return or a guarded parameter. */
export const ownerName = (owner: FunctionNode): string =>
  functionName(owner) ?? "anonymous function"

/** How a message names a class property or accessor. */
export const propertyName = (
  context: Context,
  key: ESTree.PropertyKey,
  computed: boolean
): string =>
  key.type === "PrivateIdentifier"
    ? key.name
    : (keyName(key, computed) ?? context.sourceCode.getText(key))
