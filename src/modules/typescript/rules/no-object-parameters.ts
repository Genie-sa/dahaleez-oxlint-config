import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import {
  collectFileTypes,
  isObjectKeyword,
  someResolved,
} from "../../../lib/type-syntax.ts"
import {
  annotatedParameters,
  parameterLabel,
  signatureVisitor,
} from "../internal/signatures.ts"
import type { ParameterCandidate } from "../internal/signatures.ts"
import {
  hasFlag,
  typedVerdicts,
  typesOfTypeNodes,
  unionParts,
} from "../internal/typed.ts"

export const noObjectParameters: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow a parameter typed `object`, or a union or alias holding it, in any signature: functions, methods, type guards, callback and constructor types alike.",
    },
    schema: [],
    messages: {
      objectParameter:
        "Name the shape parameter `{{parameter}}` takes: `object` admits any non-primitive and promises no property. Declare an interface for what the body reads, take `unknown` and decode it at the boundary, or use a type parameter (`<T extends object>`) when only identity matters.",
    },
  },
  createOnce(context) {
    const candidates: Array<ParameterCandidate> = []
    return {
      before() {
        candidates.length = 0
      },
      ...signatureVisitor((owner) => {
        candidates.push(...annotatedParameters(owner))
      }),
      "Program:exit"(program) {
        const typed = typedVerdicts(context, candidates, (file, found) =>
          unionParts(
            file,
            typesOfTypeNodes(
              file,
              found.map(({ annotation }) => annotation)
            )
          ).map((members) =>
            members?.some((member) => hasFlag(member, file.flags.NonPrimitive))
          )
        )
        const types = collectFileTypes(program)
        for (const [index, { annotation, parameter }] of candidates.entries()) {
          if (
            typed?.[index] === true ||
            someResolved(annotation, types, isObjectKeyword)
          ) {
            context.report({
              node: annotation,
              messageId: "objectParameter",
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
