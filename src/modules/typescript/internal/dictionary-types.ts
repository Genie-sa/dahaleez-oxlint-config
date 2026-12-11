import type { ESTree } from "@oxlint/plugins"

import {
  dereference,
  hasOnlyEmptyMembers,
  isEmptyInterface,
  isGlobalTypeReference,
  referencedName,
  TOP_LEVEL,
  typeBindingAt,
} from "../../../lib/type-syntax.ts"
import type { Resolution } from "../../../lib/type-syntax.ts"
import {
  isGlobalWrapper,
  typeArguments,
  unwrapTransparent,
} from "./alias-substitution.ts"
import type { TypeScope } from "./alias-substitution.ts"

type UnsafeKind = "any" | "loose" | undefined

/** `unknown`, `any`, `object`, `Object`, `{}` or an empty interface, through unions, intersections, wrappers and aliases. */
const unsafeKind = (
  type: ESTree.TSType,
  scope: TypeScope,
  at: Resolution
): UnsafeKind => {
  const unwrapped = unwrapTransparent(type)
  switch (unwrapped.type) {
    case "TSAnyKeyword":
      return "any"
    case "TSUnknownKeyword":
    case "TSObjectKeyword":
      return "loose"
    case "TSTypeLiteral":
      return hasOnlyEmptyMembers(unwrapped.members) ? "loose" : undefined
    case "TSUnionType":
      return unwrapped.types.some(
        (member) => unsafeKind(member, scope, at) !== undefined
      )
        ? "loose"
        : undefined
    case "TSIntersectionType": {
      const kinds = unwrapped.types.map((member) =>
        unsafeKind(member, scope, at)
      )
      if (kinds.includes("any")) {
        return "any"
      }
      return kinds.length > 0 && kinds.every((kind) => kind !== undefined)
        ? "loose"
        : undefined
    }
    case "TSTypeReference":
      return unsafeReferenceKind(unwrapped, scope, at)
    default:
      return undefined
  }
}

const unsafeReferenceKind = (
  type: ESTree.TSTypeReference,
  scope: TypeScope,
  at: Resolution
): UnsafeKind => {
  const name = referencedName(type)
  if (name === undefined) {
    return undefined
  }
  if (isGlobalWrapper(type, name, scope)) {
    const [wrapped] = typeArguments(type)
    return wrapped === undefined ? undefined : unsafeKind(wrapped, scope, at)
  }
  if (isGlobalTypeReference(type, "Object", scope.types)) {
    return "loose"
  }
  if (isEmptyInterface(typeBindingAt(scope.types, type, name))) {
    return "loose"
  }
  const next = dereference(scope.types, type, at)
  return next.kind === "type"
    ? unsafeKind(next.type, scope, next.at)
    : undefined
}

interface DictionaryValue {
  readonly type: ESTree.TSType
  readonly at: Resolution
}

const dictionaryValues = (
  type: ESTree.TSType,
  scope: TypeScope,
  at: Resolution
): ReadonlyArray<DictionaryValue> => {
  const unwrapped = unwrapTransparent(type)
  switch (unwrapped.type) {
    case "TSTypeLiteral":
      return unwrapped.members.flatMap((member) =>
        member.type === "TSIndexSignature"
          ? [{ type: member.typeAnnotation.typeAnnotation, at }]
          : []
      )
    case "TSMappedType":
      return unwrapped.typeAnnotation === null
        ? []
        : [{ type: unwrapped.typeAnnotation, at }]
    case "TSTypeReference":
      return referenceDictionaryValues(unwrapped, scope, at)
    default:
      return []
  }
}

/** `Record<K, V>`, a wrapper or `Pick`/`Omit` of a dictionary, or an alias or bound parameter that resolves to one. */
const referenceDictionaryValues = (
  type: ESTree.TSTypeReference,
  scope: TypeScope,
  at: Resolution
): ReadonlyArray<DictionaryValue> => {
  const name = referencedName(type)
  if (name === undefined) {
    return []
  }
  const [first, second] = typeArguments(type)
  if (isGlobalTypeReference(type, "Record", scope.types)) {
    return second === undefined ? [] : [{ type: second, at }]
  }
  const passesThrough =
    isGlobalWrapper(type, name, scope) ||
    isGlobalTypeReference(type, "Pick", scope.types) ||
    isGlobalTypeReference(type, "Omit", scope.types)
  if (passesThrough) {
    return first === undefined ? [] : dictionaryValues(first, scope, at)
  }
  const next = dereference(scope.types, type, at)
  return next.kind === "type" ? dictionaryValues(next.type, scope, next.at) : []
}

/** Whether a dictionary value type is an escape hatch: `unknown`, `any`, `object`, `{}`, or a union or alias holding one. */
export const isUnsafeDictionaryValue = (
  type: ESTree.TSType,
  scope: TypeScope
): boolean => unsafeKind(type, scope, TOP_LEVEL) !== undefined

/** Whether `type` is a dictionary (`Record`, index signature, mapped type, or an alias of one) with an escape-hatch value type. */
export const isUnsafeDictionary = (
  type: ESTree.TSType,
  scope: TypeScope
): boolean =>
  dictionaryValues(type, scope, TOP_LEVEL).some(
    (value) => unsafeKind(value.type, scope, value.at) !== undefined
  )
