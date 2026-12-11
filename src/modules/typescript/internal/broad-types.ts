import type { Context, ESTree } from "@oxlint/plugins"

import { isGlobalTypeAt } from "../../../lib/type-syntax.ts"

/** How a binding erased its type: to `unknown`/`any`, to `object`, or to an open record of unknowns. */
export type BroadKind = "top" | "object" | "record"

export const unwrapType = (type: ESTree.TSType): ESTree.TSType =>
  type.type === "TSParenthesizedType" ? unwrapType(type.typeAnnotation) : type

const isTopType = (type: ESTree.TSType): boolean => {
  const unwrapped = unwrapType(type)
  return (
    unwrapped.type === "TSUnknownKeyword" || unwrapped.type === "TSAnyKeyword"
  )
}

const isOpenKey = (type: ESTree.TSType, context: Context): boolean => {
  const unwrapped = unwrapType(type)
  switch (unwrapped.type) {
    case "TSStringKeyword":
    case "TSNumberKeyword":
    case "TSSymbolKeyword":
      return true
    case "TSUnionType":
      return unwrapped.types.every((member) => isOpenKey(member, context))
    default:
      return isGlobalTypeAt(context, unwrapped, "PropertyKey")
  }
}

/** `Readonly<T>` for the global `Readonly`: the `T` it wraps. */
const readonlyInner = (
  type: ESTree.TSType,
  context: Context
): ESTree.TSType | undefined =>
  isGlobalTypeAt(context, type, "Readonly")
    ? type.typeArguments?.params[0]
    : undefined

/** `Record<string, unknown>`, `{ [key: string]: unknown }` or either under `Readonly`. */
const isOpenRecord = (type: ESTree.TSType, context: Context): boolean => {
  const unwrapped = unwrapType(type)
  const inner = readonlyInner(unwrapped, context)
  if (inner !== undefined) {
    return isOpenRecord(inner, context)
  }
  if (isGlobalTypeAt(context, unwrapped, "Record")) {
    const [key, value, ...rest] = unwrapped.typeArguments?.params ?? []
    return (
      rest.length === 0 &&
      key !== undefined &&
      value !== undefined &&
      isOpenKey(key, context) &&
      isTopType(value)
    )
  }
  if (unwrapped.type !== "TSTypeLiteral") {
    return false
  }
  const [member, ...rest] = unwrapped.members
  if (rest.length > 0 || member?.type !== "TSIndexSignature") {
    return false
  }
  const [parameter, ...extra] = member.parameters
  return (
    extra.length === 0 &&
    parameter !== undefined &&
    isOpenKey(parameter.typeAnnotation.typeAnnotation, context) &&
    isTopType(member.typeAnnotation.typeAnnotation)
  )
}

export const broadKindOf = (
  type: ESTree.TSType,
  context: Context
): BroadKind | undefined => {
  if (isTopType(type)) {
    return "top"
  }
  if (unwrapType(type).type === "TSObjectKeyword") {
    return "object"
  }
  return isOpenRecord(type, context) ? "record" : undefined
}

export const isDefinitelyObject = (type: ESTree.TSType): boolean => {
  const unwrapped = unwrapType(type)
  switch (unwrapped.type) {
    case "TSArrayType":
    case "TSConstructorType":
    case "TSFunctionType":
    case "TSMappedType":
    case "TSObjectKeyword":
    case "TSTupleType":
      return true
    case "TSTypeLiteral":
      return unwrapped.members.length > 0
    case "TSIntersectionType":
      return unwrapped.types.every((member) => isDefinitelyObject(member))
    case "TSTypeOperator":
      return (
        unwrapped.operator === "readonly" &&
        isDefinitelyObject(unwrapped.typeAnnotation)
      )
    default:
      return false
  }
}

/** A record type that names fields, or whose values say more than `unknown`. */
export const isNarrowerRecord = (
  type: ESTree.TSType,
  context: Context
): boolean => {
  const unwrapped = unwrapType(type)
  if (unwrapped.type === "TSTypeLiteral") {
    return unwrapped.members.some(
      (member) => member.type !== "TSIndexSignature"
    )
  }
  const inner = readonlyInner(unwrapped, context)
  if (inner !== undefined) {
    return isNarrowerRecord(inner, context)
  }
  if (!isGlobalTypeAt(context, unwrapped, "Record")) {
    return false
  }
  const [key, value, ...rest] = unwrapped.typeArguments?.params ?? []
  return (
    rest.length === 0 &&
    key !== undefined &&
    value !== undefined &&
    !isTopType(value)
  )
}
