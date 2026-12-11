import type { Context, ESTree, Variable } from "@oxlint/plugins"

import { memberName, unwrapChain } from "../../../lib/ast.ts"
import {
  constInitializerOf,
  isReassigned,
  variableOf,
} from "../../../lib/scope.ts"
import { isGlobalTypeAt } from "./type-syntax.ts"

/** Array methods whose result is a new array when their receiver is one. */
const ARRAY_RETURNING: ReadonlySet<string> = new Set([
  "map",
  "filter",
  "flatMap",
  "slice",
  "concat",
  "toSorted",
  "toReversed",
  "toSpliced",
  "with",
])

export interface MethodCall {
  readonly name: string
  readonly receiver: ESTree.Node
}

/** `{ name, receiver }` for `receiver.name(…)`, `receiver["name"](…)` and `receiver?.name(…)`. */
export const methodCall = (node: ESTree.Node): MethodCall | undefined => {
  const call = unwrapChain(node)
  if (call.type !== "CallExpression") {
    return undefined
  }
  const callee = unwrapChain(call.callee)
  if (callee.type !== "MemberExpression") {
    return undefined
  }
  const name = memberName(callee)
  return name === undefined ? undefined : { name, receiver: callee.object }
}

const isArrayAnnotation = (context: Context, type: ESTree.TSType): boolean => {
  switch (type.type) {
    case "TSArrayType":
    case "TSTupleType":
      return true
    case "TSParenthesizedType":
      return isArrayAnnotation(context, type.typeAnnotation)
    case "TSTypeOperator":
      return (
        type.operator === "readonly" &&
        isArrayAnnotation(context, type.typeAnnotation)
      )
    case "TSTypeReference":
      return (
        isGlobalTypeAt(context, type, "Array") ||
        isGlobalTypeAt(context, type, "ReadonlyArray")
      )
    default:
      return false
  }
}

const isArrayVariable = (
  context: Context,
  variable: Variable,
  seen: Set<Variable>
): boolean => {
  if (seen.has(variable) || isReassigned(variable)) {
    return false
  }
  seen.add(variable)
  const annotated = variable.identifiers.find(
    (identifier) =>
      identifier.typeAnnotation !== null &&
      identifier.typeAnnotation !== undefined
  )
  const annotation = annotated?.typeAnnotation?.typeAnnotation
  if (annotation !== undefined) {
    return isArrayAnnotation(context, annotation)
  }
  const initializer = constInitializerOf(variable)
  return initializer !== undefined && isArray(context, initializer, seen)
}

const isArray = (
  context: Context,
  node: ESTree.Node,
  seen: Set<Variable>
): boolean => {
  const unwrapped = unwrapChain(node)
  if (unwrapped.type === "ArrayExpression") {
    return true
  }
  if (unwrapped.type === "Identifier") {
    const variable = variableOf(context, unwrapped)
    return variable !== undefined && isArrayVariable(context, variable, seen)
  }
  const call = methodCall(unwrapped)
  return (
    call !== undefined &&
    ARRAY_RETURNING.has(call.name) &&
    isArray(context, call.receiver, seen)
  )
}

/**
 * Whether the file itself shows `node` is an array: an array literal, a
 * binding annotated or initialized as one and never reassigned, or an
 * array-returning method called on one. An `Array<…>` annotation counts only
 * when `Array` is the global at that spot. Unknown receivers, `Map`, `Set` and
 * iterator helpers (`.values().map(…)`) are not.
 */
export const isKnownArray = (context: Context, node: ESTree.Node): boolean =>
  isArray(context, node, new Set())
