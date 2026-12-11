import type { ESTree } from "@oxlint/plugins"

import {
  collectFileTypes,
  isGlobalTypeReference,
} from "../../../lib/type-syntax.ts"
import type { FileTypes } from "../../../lib/type-syntax.ts"

/** The type context of one file, shared by the rules that resolve aliases. */
export interface TypeScope {
  readonly types: FileTypes
}

const TRANSPARENT_WRAPPERS: ReadonlySet<string> = new Set([
  "Readonly",
  "Partial",
  "Required",
  "NonNullable",
])

export const collectTypeScope = (program: ESTree.Program): TypeScope => ({
  types: collectFileTypes(program),
})

export const unwrapTransparent = (type: ESTree.TSType): ESTree.TSType => {
  let current = type
  while (
    current.type === "TSParenthesizedType" ||
    (current.type === "TSTypeOperator" && current.operator === "readonly")
  ) {
    current = current.typeAnnotation
  }
  return current
}

export const typeArguments = (
  type: ESTree.TSTypeReference
): ReadonlyArray<ESTree.TSType> => type.typeArguments?.params ?? []

/** `Readonly<T>`, `Partial<T>`, `Required<T>` or `NonNullable<T>` for the global wrapper, which keeps `T`'s values. */
export const isGlobalWrapper = (
  type: ESTree.TSTypeReference,
  name: string,
  scope: TypeScope
): boolean =>
  TRANSPARENT_WRAPPERS.has(name) &&
  isGlobalTypeReference(type, name, scope.types)
