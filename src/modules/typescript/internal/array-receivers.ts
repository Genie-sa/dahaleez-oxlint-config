import type { Context, ESTree } from "@oxlint/plugins"

import type { TsrsFile, TsrsType } from "../../../lib/tsrs.ts"
import { hasFlag, typedVerdicts, unionParts } from "./typed.ts"

export interface ArrayCandidate {
  /** The value the method is called on, or `undefined` when the call is an Effect `Array` helper that takes no receiver. */
  readonly receiver: ESTree.Node | undefined
  readonly report: () => void
}

const areArrays = (
  file: TsrsFile,
  candidates: ReadonlyArray<ArrayCandidate>
): ReadonlyArray<boolean | undefined> => {
  const receivers = candidates.flatMap(({ receiver }) =>
    receiver === undefined ? [] : [receiver]
  )
  const parts = unionParts(file, file.typesOf(receivers)).map((members) =>
    members?.filter(
      (member) =>
        !hasFlag(
          member,
          file.flags.Null | file.flags.Undefined | file.flags.Void
        )
    )
  )
  const flat: Array<TsrsType> = parts.flatMap((members) => members ?? [])
  const answers = file.batch(
    flat.map((type) => file.checker.isArrayType.gen(type))
  )
  let next = 0
  const verdicts = parts.map((members) => {
    if (members === undefined) {
      return undefined
    }
    const slice = answers.slice(next, next + members.length)
    next += members.length
    return slice.length > 0 && slice.every(Boolean)
  })
  let receiverIndex = 0
  return candidates.map(({ receiver }) => {
    if (receiver === undefined) {
      return true
    }
    const verdict = verdicts[receiverIndex]
    receiverIndex += 1
    return verdict
  })
}

/**
 * Reports every candidate whose receiver tsrs types as an array, so `Map#forEach`
 * and a custom `sort` stay quiet. Without types, or where a receiver has no
 * type, it reports by the method name alone. Call it from `Program:exit`.
 */
export const reportArrayCandidates = (
  context: Context,
  candidates: ReadonlyArray<ArrayCandidate>
): void => {
  const verdicts = typedVerdicts(context, candidates, areArrays)
  for (const [index, candidate] of candidates.entries()) {
    if (verdicts?.[index] !== false) {
      candidate.report()
    }
  }
}
