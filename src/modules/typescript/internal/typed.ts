import type { Context, ESTree } from "@oxlint/plugins"

import { tsrsServices } from "../../../lib/tsrs.ts"
import type { TsrsFile, TsrsNode, TsrsType } from "../../../lib/tsrs.ts"

/**
 * Typed answers for `candidates` from one tsrs batch, or `undefined` when
 * type information is off or failed, so the rule takes its syntax-only path.
 * Call it from `Program:exit`.
 */
export const typedVerdicts = <Candidate, Verdict>(
  context: Context,
  candidates: ReadonlyArray<Candidate>,
  decide: (
    file: TsrsFile,
    candidates: ReadonlyArray<Candidate>
  ) => ReadonlyArray<Verdict | undefined>
): ReadonlyArray<Verdict | undefined> | undefined =>
  candidates.length === 0
    ? []
    : tsrsServices(context)?.run((file) => decide(file, candidates))

const sameSpan = (file: TsrsFile, outer: TsrsNode, inner: TsrsNode): boolean =>
  outer.getEnd() === inner.getEnd() &&
  outer.getStart(file.sourceFile) === inner.getStart(file.sourceFile)

/**
 * The types written type nodes denote. `file.tsNode` answers the innermost
 * tsrs node with a range, which for `Alias` (a reference without arguments)
 * is its name, typed `any`; the outermost node with that range is the type.
 */
export const typesOfTypeNodes = (
  file: TsrsFile,
  nodes: ReadonlyArray<ESTree.Node>
): Array<TsrsType | undefined> => {
  const mapped = nodes.map((node) => {
    let current = file.tsNode(node)
    while (
      current?.parent !== undefined &&
      sameSpan(file, current.parent, current)
    ) {
      current = current.parent
    }
    return current
  })
  const found = mapped.filter((node) => node !== undefined)
  const types = found.length === 0 ? [] : file.checker.getTypeAtLocation(found)
  let next = 0
  return mapped.map((node) => {
    if (node === undefined) {
      return undefined
    }
    const type = types[next]
    next += 1
    return type
  })
}

/** Each type's union members, or the type alone when it is not a union. */
export const unionParts = (
  file: TsrsFile,
  types: ReadonlyArray<TsrsType | undefined>
): Array<ReadonlyArray<TsrsType> | undefined> => {
  const unions = types.filter((type) => type?.isUnionType() === true)
  const members = file.batch(
    unions.flatMap((type) => (type === undefined ? [] : [type.getTypes.gen()]))
  )
  const byUnion = new Map<TsrsType | undefined, ReadonlyArray<TsrsType>>(
    unions.map((type, index) => [type, members[index] ?? []])
  )
  return types.map((type) => {
    if (type === undefined) {
      return undefined
    }
    return byUnion.get(type) ?? [type]
  })
}

/** Each type's property names, in one round trip. */
export const propertyNames = (
  file: TsrsFile,
  types: ReadonlyArray<TsrsType | undefined>
): Array<ReadonlyArray<string> | undefined> => {
  const present = types.filter((type) => type !== undefined)
  const properties = file.batch(
    present.map((type) => file.checker.getPropertiesOfType.gen(type))
  )
  const byType = new Map<TsrsType, ReadonlyArray<string>>(
    present.map((type, index) => [
      type,
      (properties[index] ?? []).map(({ name }) => name),
    ])
  )
  return types.map((type) =>
    type === undefined ? undefined : byType.get(type)
  )
}

export const hasFlag = (type: TsrsType, flag: number): boolean =>
  (type.flags & flag) !== 0

/** `any`, `unknown` or a type parameter: a type that says nothing about the value. */
export const isOpaque = (file: TsrsFile, type: TsrsType): boolean =>
  hasFlag(type, file.flags.Any | file.flags.Unknown | file.flags.TypeParameter)

/** Effect 4 marks its data types with `~effect/<Module>` properties: Effect, Layer, Stream, Schema, Option, Context. */
export const isEffectTypeProperties = (
  names: ReadonlyArray<string> | undefined
): boolean => names?.some((name) => name.startsWith("~effect/")) === true

/** Each type as the checker prints it, in one round trip. */
export const typeStrings = (
  file: TsrsFile,
  types: ReadonlyArray<TsrsType | undefined>
): Array<string | undefined> => {
  const present = types.filter((type) => type !== undefined)
  const printed = file.batch(
    present.map((type) => file.checker.typeToString.gen(type))
  )
  const byType = new Map<TsrsType, string>(
    present.flatMap((type, index) => {
      const text = printed[index]
      return text === undefined ? [] : [[type, text]]
    })
  )
  return types.map((type) =>
    type === undefined ? undefined : byType.get(type)
  )
}
