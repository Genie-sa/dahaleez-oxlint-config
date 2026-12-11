import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import {
  collectFileTypes,
  isUnknownKeyword,
  someResolved,
} from "../../../lib/type-syntax.ts"
import {
  annotatedParameters,
  isBoundarySignatureParameter,
  parameterIdentifier,
  parameterLabel,
  signatureVisitor,
} from "../internal/signatures.ts"
import type { ParameterCandidate } from "../internal/signatures.ts"
import { hasFlag, typedVerdicts, typesOfTypeNodes } from "../internal/typed.ts"

/** An error, rejection or cause is `unknown` by nature: anything can be thrown. */
const THROWN_NAME =
  /^(?:e|err|error|exception|cause|reason|failure|defect)$|(?:Error|Cause|Reason)$/u

export const noUnknownParameters: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow a parameter typed `unknown` outside boundary code; type guards, callbacks a caller types, overload implementations, thrown values, and bodies that narrow the value or only stringify it or attach it as a `cause` are allowed.",
    },
    schema: [],
    messages: {
      unknownParameter:
        "Accept the decoded type: parameter `{{parameter}}` takes `unknown`. Decode `unknown` into a named schema at the I/O boundary, or narrow it here if this function is that boundary.",
    },
  },
  createOnce(context) {
    const candidates: Array<ParameterCandidate> = []
    return {
      before() {
        candidates.length = 0
      },
      ...signatureVisitor((owner) => {
        for (const candidate of annotatedParameters(owner)) {
          const name = parameterIdentifier(candidate.parameter)?.name ?? ""
          if (
            !THROWN_NAME.test(name) &&
            !isBoundarySignatureParameter(context, candidate)
          ) {
            candidates.push(candidate)
          }
        }
      }),
      "Program:exit"(program) {
        const typed = typedVerdicts(context, candidates, (file, found) =>
          typesOfTypeNodes(
            file,
            found.map(({ annotation }) => annotation)
          ).map((type) =>
            type === undefined ? undefined : hasFlag(type, file.flags.Unknown)
          )
        )
        const types = collectFileTypes(program)
        for (const [index, { annotation, parameter }] of candidates.entries()) {
          if (
            typed?.[index] ??
            someResolved(annotation, types, isUnknownKeyword)
          ) {
            context.report({
              node: annotation,
              messageId: "unknownParameter",
              data: {
                parameter: parameterLabel(parameter, context.sourceCode),
              },
            })
          }
        }
      },
    }
  },
})
