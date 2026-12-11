import type { ESTree } from "@oxlint/plugins"

import {
  dereference,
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

/** What an explicit type widens a known value to. */
export type WideningTarget =
  | "unknown"
  | "object"
  | "open dictionary"
  | "anonymous object"
  | "generic container"

const isBroadKey = (
  type: ESTree.TSType,
  scope: TypeScope,
  at: Resolution
): boolean => {
  const unwrapped = unwrapTransparent(type)
  switch (unwrapped.type) {
    case "TSStringKeyword":
    case "TSNumberKeyword":
    case "TSSymbolKeyword":
      return true
    case "TSUnionType":
      return unwrapped.types.some((member) => isBroadKey(member, scope, at))
    case "TSTypeReference":
      break
    default:
      return false
  }
  if (isGlobalTypeReference(unwrapped, "PropertyKey", scope.types)) {
    return true
  }
  const next = dereference(scope.types, unwrapped, at)
  return next.kind === "type" && isBroadKey(next.type, scope, next.at)
}

const hasBroadRecordKey = (
  type: ESTree.TSTypeReference,
  scope: TypeScope,
  at: Resolution
): boolean => {
  const [key] = typeArguments(type)
  return key === undefined || isBroadKey(key, scope, at)
}

const unionTarget = (
  members: ReadonlyArray<WideningTarget | undefined>
): WideningTarget | undefined => {
  if (members.includes("unknown")) {
    return "unknown"
  }
  return members.includes("object") ? "object" : undefined
}

/** A target reached through an alias: literal object types there are owner contracts, not anonymous ones. */
const aliasedTarget = (
  type: ESTree.TSType,
  scope: TypeScope,
  at: Resolution
): WideningTarget | undefined => {
  const unwrapped = unwrapTransparent(type)
  switch (unwrapped.type) {
    case "TSUnknownKeyword":
      return "unknown"
    case "TSObjectKeyword":
      return "object"
    case "TSTypeLiteral":
      if (
        unwrapped.members.some((member) => member.type === "TSIndexSignature")
      ) {
        return "open dictionary"
      }
      return unwrapped.members.length === 0 ? "object" : undefined
    case "TSMappedType":
      return isBroadKey(unwrapped.constraint, scope, at)
        ? "open dictionary"
        : undefined
    case "TSUnionType":
      return unionTarget(
        unwrapped.types.map((member) => aliasedTarget(member, scope, at))
      )
    case "TSTypeReference":
      return aliasedReferenceTarget(unwrapped, scope, at)
    default:
      return undefined
  }
}

const aliasedReferenceTarget = (
  type: ESTree.TSTypeReference,
  scope: TypeScope,
  at: Resolution
): WideningTarget | undefined => {
  const name = referencedName(type)
  if (name === undefined) {
    return undefined
  }
  if (isGlobalWrapper(type, name, scope)) {
    const [wrapped] = typeArguments(type)
    return wrapped === undefined ? undefined : aliasedTarget(wrapped, scope, at)
  }
  if (isGlobalTypeReference(type, "Record", scope.types)) {
    return hasBroadRecordKey(type, scope, at) ? "open dictionary" : undefined
  }
  if (isGlobalTypeReference(type, "Object", scope.types)) {
    return "object"
  }
  if (isEmptyInterface(typeBindingAt(scope.types, type, name))) {
    return "object"
  }
  const next = dereference(scope.types, type, at)
  return next.kind === "type"
    ? aliasedTarget(next.type, scope, next.at)
    : undefined
}

/**
 * The broad target an explicit type annotation or assertion widens a value
 * to: `unknown`, `object` (or `{}`), an open dictionary (an index signature,
 * a mapped type, a `Record` with a `string`, `number`, `symbol` or
 * `PropertyKey` key), an anonymous object literal type, or a generic alias
 * that resolves to an open dictionary.
 */
export const wideningTarget = (
  type: ESTree.TSType,
  scope: TypeScope
): WideningTarget | undefined => {
  const unwrapped = unwrapTransparent(type)
  switch (unwrapped.type) {
    case "TSUnknownKeyword":
      return "unknown"
    case "TSObjectKeyword":
      return "object"
    case "TSTypeLiteral":
      if (
        unwrapped.members.some((member) => member.type === "TSIndexSignature")
      ) {
        return "open dictionary"
      }
      return unwrapped.members.length === 0 ? "object" : "anonymous object"
    case "TSMappedType":
      return "open dictionary"
    case "TSUnionType":
      return unionTarget(
        unwrapped.types.map((member) => wideningTarget(member, scope))
      )
    case "TSTypeReference":
      break
    default:
      return undefined
  }
  const name = referencedName(unwrapped)
  if (name === undefined) {
    return undefined
  }
  if (isGlobalWrapper(unwrapped, name, scope)) {
    const [wrapped] = typeArguments(unwrapped)
    return wrapped === undefined ? undefined : wideningTarget(wrapped, scope)
  }
  const binding = typeBindingAt(scope.types, unwrapped, name)
  if (
    binding.kind === "alias" &&
    (binding.node.typeParameters?.params.length ?? 0) > 0
  ) {
    const next = dereference(scope.types, unwrapped, TOP_LEVEL)
    const resolved =
      next.kind === "type"
        ? aliasedTarget(next.type, scope, next.at)
        : undefined
    return resolved === "open dictionary" ? "generic container" : undefined
  }
  return aliasedReferenceTarget(unwrapped, scope, TOP_LEVEL)
}
