import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { nearestFunction, unwrapExpression } from "../../../lib/ast.ts"
import { isUnshadowedGlobal, variableOf } from "../../../lib/scope.ts"
import {
  collectFileTypes,
  isTypeParameterAt,
  referencedName,
  someResolved,
} from "../../../lib/type-syntax.ts"
import type { FileTypes } from "../../../lib/type-syntax.ts"
import { hasFlag, typedVerdicts, unionParts } from "../internal/typed.ts"

const EQUALITY: ReadonlySet<string> = new Set(["===", "!==", "==", "!="])

/** Only the nearest function counts: a closure inside a type guard is not itself the guard. */
const isInsideTypeGuard = (node: ESTree.Node): boolean =>
  nearestFunction(node)?.returnType?.typeAnnotation.type === "TSTypePredicate"

/** `typeof x === "undefined"` asks whether a binding exists at all, which no decoder answers. */
const isExistenceProbe = (node: ESTree.UnaryExpression): boolean => {
  const { parent } = node
  if (parent.type !== "BinaryExpression" || !EQUALITY.has(parent.operator)) {
    return false
  }
  const other = parent.left === node ? parent.right : parent.left
  return other.type === "Literal" && other.value === "undefined"
}

const annotationOf = (
  context: Context,
  node: ESTree.Node
): ESTree.TSType | "caught" | undefined => {
  const operand = unwrapExpression(node)
  if (operand.type !== "Identifier") {
    return undefined
  }
  const [definition] = variableOf(context, operand)?.defs ?? []
  if (definition?.type === "CatchClause") {
    return "caught"
  }
  const binding =
    definition?.type === "Variable" &&
    definition.node.type === "VariableDeclarator"
      ? definition.node.id
      : definition?.name
  return binding?.type === "Identifier"
    ? (binding.typeAnnotation?.typeAnnotation ?? undefined)
    : undefined
}

const PRIMITIVE_KEYWORDS: ReadonlySet<string> = new Set([
  "TSBigIntKeyword",
  "TSBooleanKeyword",
  "TSLiteralType",
  "TSNullKeyword",
  "TSNumberKeyword",
  "TSStringKeyword",
  "TSSymbolKeyword",
  "TSTemplateLiteralType",
  "TSUndefinedKeyword",
])

/**
 * A `typeof` check is the only way to tell the members apart: the value is
 * opaque (`unknown`, `any`, a type parameter) or a union holding a primitive,
 * which carries no tag to branch on.
 */
const isNeededCheck = (
  members: ReadonlyArray<"opaque" | "primitive" | "object">
): boolean =>
  members.includes("opaque") ||
  (members.length > 1 && members.includes("primitive"))

/** Without types: a `catch` binding, an unannotated value, or an annotation `isNeededCheck` accepts. */
const isNeededBySyntax = (
  context: Context,
  node: ESTree.Node,
  types: FileTypes
): boolean => {
  const annotation = annotationOf(context, node)
  if (annotation === "caught" || annotation === undefined) {
    return true
  }
  const members: Array<"opaque" | "primitive" | "object"> = []
  someResolved(annotation, types, (member) => {
    const name = referencedName(member)
    if (
      member.type === "TSUnknownKeyword" ||
      member.type === "TSAnyKeyword" ||
      (name !== undefined && isTypeParameterAt(types, member, name))
    ) {
      members.push("opaque")
    } else {
      members.push(PRIMITIVE_KEYWORDS.has(member.type) ? "primitive" : "object")
    }
    return false
  })
  return isNeededCheck(members)
}

export const noRuntimeTypeof: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Disallow `typeof` checks on values whose type is already known; narrowing `unknown`, `any` or a type parameter, type guards, and host probes (`typeof window`, `typeof x === "undefined"`) are allowed.',
    },
    schema: [],
    messages: {
      runtimeTypeof:
        "Branch on the domain value instead of its representation: the type already says what this value is, so the `typeof` check is either redundant or stands in for a missing tag. Use a discriminated union, or decode `unknown` into a named schema at the I/O boundary.",
    },
  },
  createOnce(context) {
    const candidates: Array<ESTree.UnaryExpression> = []
    return {
      before() {
        candidates.length = 0
        return context.sourceCode.text.includes("typeof")
      },
      UnaryExpression(node) {
        if (
          node.operator === "typeof" &&
          !isExistenceProbe(node) &&
          !isInsideTypeGuard(node) &&
          !(
            node.argument.type === "Identifier" &&
            isUnshadowedGlobal(context, node.argument)
          )
        ) {
          candidates.push(node)
        }
      },
      "Program:exit"(program) {
        const typed = typedVerdicts(context, candidates, (file, found) => {
          const { flags } = file
          const opaque = flags.Any | flags.Unknown | flags.TypeParameter
          const primitive =
            flags.StringLike |
            flags.NumberLike |
            flags.Boolean |
            flags.BooleanLiteral |
            flags.BigInt |
            flags.BigIntLiteral |
            flags.EnumLiteral |
            flags.UniqueESSymbol |
            flags.Null |
            flags.Undefined |
            flags.Void
          return unionParts(
            file,
            file.typesOf(found.map(({ argument }) => argument))
          ).map((members) =>
            members === undefined
              ? undefined
              : isNeededCheck(
                  members.map((member) => {
                    if (hasFlag(member, opaque)) {
                      return "opaque"
                    }
                    return hasFlag(member, primitive) ? "primitive" : "object"
                  })
                )
          )
        })
        const types = collectFileTypes(program)
        for (const [index, node] of candidates.entries()) {
          if (!(
            typed?.[index] ?? isNeededBySyntax(context, node.argument, types)
          )) {
            context.report({ node, messageId: "runtimeTypeof" })
          }
        }
      },
    }
  },
})
