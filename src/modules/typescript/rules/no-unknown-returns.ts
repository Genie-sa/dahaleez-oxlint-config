import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import {
  collectFileTypes,
  isGlobalTypeReference,
  isUnknownKeyword,
  someResolved,
} from "../../../lib/type-syntax.ts"
import type { FileTypes } from "../../../lib/type-syntax.ts"
import { signatureVisitor } from "../internal/signatures.ts"
import { hasFlag, typedVerdicts, typesOfTypeNodes } from "../internal/typed.ts"

const PROMISES: ReadonlyArray<string> = ["Promise", "PromiseLike"]

/** The awaited argument of a global `Promise<T>` or `PromiseLike<T>`. */
const promisedArgument = (
  type: ESTree.TSType,
  types: FileTypes
): ESTree.TSType | undefined =>
  PROMISES.some((name) => isGlobalTypeReference(type, name, types)) &&
  type.type === "TSTypeReference"
    ? type.typeArguments?.params[0]
    : undefined

/** `Promise<unknown>` hands `unknown` to an awaiting caller, so the promised type is the one judged. */
const judgedType = (type: ESTree.TSType, types: FileTypes): ESTree.TSType =>
  promisedArgument(type, types) ?? type

/** `unknown`, or a union member, alias or promise of one, read in one context so alias cycles stay guarded. */
const resolvesToUnknown = (type: ESTree.TSType, types: FileTypes): boolean =>
  someResolved(type, types, (member, descend) => {
    const promised = promisedArgument(member, types)
    return promised === undefined ? isUnknownKeyword(member) : descend(promised)
  })

export const noUnknownReturns: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow a signature whose return type resolves to `unknown` or `Promise<unknown>`, through unions and aliases: functions, methods, callback and constructor types alike.",
    },
    schema: [],
    messages: {
      unknownReturn:
        "Return the decoded type: this hands `unknown` to every caller. Decode the value into a named schema here, at the I/O boundary, and return that type. A callback whose result is ignored returns `void`.",
    },
  },
  createOnce(context) {
    const candidates: Array<ESTree.TSType> = []
    let types: FileTypes | undefined
    return {
      before() {
        candidates.length = 0
        types = undefined
      },
      Program(program) {
        types = collectFileTypes(program)
      },
      ...signatureVisitor((owner) => {
        const annotation = owner.returnType?.typeAnnotation
        if (
          annotation !== undefined &&
          types !== undefined &&
          annotation.type !== "TSTypePredicate"
        ) {
          candidates.push(annotation)
        }
      }),
      "Program:exit"() {
        const fileTypes = types
        if (fileTypes === undefined) {
          return
        }
        const typed = typedVerdicts(context, candidates, (file, found) =>
          typesOfTypeNodes(
            file,
            found.map((annotation) => judgedType(annotation, fileTypes))
          ).map((type) =>
            type === undefined ? undefined : hasFlag(type, file.flags.Unknown)
          )
        )
        for (const [index, annotation] of candidates.entries()) {
          if (
            typed?.[index] === true ||
            resolvesToUnknown(annotation, fileTypes)
          ) {
            context.report({ node: annotation, messageId: "unknownReturn" })
          }
        }
      },
    }
  },
})
