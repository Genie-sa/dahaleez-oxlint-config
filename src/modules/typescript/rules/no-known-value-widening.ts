import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { nearestFunction } from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { variableOf } from "../../../lib/scope.ts"
import type { TsrsFile } from "../../../lib/tsrs.ts"
import { isUnknownKeyword, someResolved } from "../../../lib/type-syntax.ts"
import { collectTypeScope } from "../internal/alias-substitution.ts"
import type { TypeScope } from "../internal/alias-substitution.ts"
import {
  hasKnownArgumentEvidence,
  hasKnownEvidence,
  isEmptyObjectLiteral,
  localFunctionOf,
  ownerName,
  propertyName,
} from "../internal/known-evidence.ts"
import {
  parameterAnnotation,
  parameterIdentifier,
} from "../internal/signatures.ts"
import {
  hasFlag,
  propertyNames,
  typedVerdicts,
  typeStrings,
  typesOfTypeNodes,
} from "../internal/typed.ts"
import { wideningTarget } from "../internal/widening-targets.ts"
import type { WideningTarget } from "../internal/widening-targets.ts"

/** A value flowing into an explicit type: a binding's initializer or assignment, a property, a return, or an assertion. */
interface Flow {
  readonly subject: string
  readonly annotation: ESTree.TSType
  readonly value: ESTree.Expression
}

interface TypedEvidence {
  /** The target the checker resolves the annotation to, when syntax could not. */
  readonly target: WideningTarget | undefined
  /** The value has a precise type: not `any`, `unknown`, `object`, a type parameter or `never`; for a dictionary, it names properties. */
  readonly known: boolean
  readonly named: boolean
  /** The checker gives the value and the annotation the same type, so nothing was widened. */
  readonly unchanged: boolean
}

const DICTIONARIES: ReadonlySet<WideningTarget> = new Set([
  "open dictionary",
  "generic container",
])

/** Targets the checker's view of the value can prove a widening into. */
const TYPED_TARGETS: ReadonlySet<WideningTarget> = new Set([
  "unknown",
  "object",
  "open dictionary",
])

const typedEvidence = (
  file: TsrsFile,
  flows: ReadonlyArray<Flow>
): Array<TypedEvidence | undefined> => {
  const annotated = typesOfTypeNodes(
    file,
    flows.map(({ annotation }) => annotation)
  )
  const values = file.typesOf(flows.map(({ value }) => value))
  const shown = typeStrings(file, annotated)
  const properties = propertyNames(file, values)
  const vague =
    file.flags.Any |
    file.flags.Unknown |
    file.flags.NonPrimitive |
    file.flags.TypeParameter |
    file.flags.Never
  return flows.map((_, index) => {
    const annotation = annotated[index]
    const value = values[index]
    if (annotation === undefined || value === undefined) {
      return undefined
    }
    let target: WideningTarget | undefined
    if (hasFlag(annotation, file.flags.Unknown)) {
      target = "unknown"
    } else if (
      hasFlag(annotation, file.flags.NonPrimitive) ||
      shown[index] === "{}"
    ) {
      target = "object"
    }
    return {
      target,
      known: !hasFlag(value, vague),
      named: (properties[index]?.length ?? 0) > 0,
      unchanged: value.id === annotation.id,
    }
  })
}

const verdict = (
  context: Context,
  flow: Flow,
  scope: TypeScope,
  typed: TypedEvidence | undefined
): WideningTarget | undefined => {
  const target = wideningTarget(flow.annotation, scope) ?? typed?.target
  if (
    target === undefined ||
    (DICTIONARIES.has(target) && isEmptyObjectLiteral(flow.value))
  ) {
    return undefined
  }
  if (hasKnownEvidence(context, flow.value)) {
    return target
  }
  const provenByTypes =
    typed !== undefined &&
    TYPED_TARGETS.has(target) &&
    typed.known &&
    !typed.unchanged &&
    (!DICTIONARIES.has(target) || typed.named)
  return provenByTypes ? target : undefined
}

/** The annotation of the binding an assignment writes, when it is a single annotated declarator. */
const assignedAnnotation = (
  context: Context,
  identifier: ESTree.IdentifierReference
): ESTree.TSType | undefined => {
  const [definition, ...rest] = variableOf(context, identifier)?.defs ?? []
  const { node } = definition ?? {}
  return rest.length === 0 &&
    node?.type === "VariableDeclarator" &&
    node.id.type === "Identifier"
    ? node.id.typeAnnotation?.typeAnnotation
    : undefined
}

const returnFlow = (
  owner: FunctionNode | undefined,
  value: ESTree.Expression
): Flow | undefined => {
  const annotation = owner?.returnType?.typeAnnotation
  return owner === undefined || annotation === undefined
    ? undefined
    : {
        subject: `return value of \`${ownerName(owner)}\``,
        annotation,
        value,
      }
}

/** `isUser(value: unknown): value is User` called on a value whose type is already known. */
const guardedArgument = (
  context: Context,
  call: ESTree.CallExpression,
  scope: TypeScope
):
  | { readonly argument: ESTree.Expression; readonly subject: string }
  | undefined => {
  const owner = localFunctionOf(context, call.callee)
  const predicate = owner?.returnType?.typeAnnotation
  if (
    owner === undefined ||
    predicate?.type !== "TSTypePredicate" ||
    predicate.parameterName.type !== "Identifier"
  ) {
    return undefined
  }
  const subjectName = predicate.parameterName.name
  const index = owner.params.findIndex(
    (parameter) => parameterIdentifier(parameter)?.name === subjectName
  )
  const parameter = owner.params[index]
  const argument = call.arguments[index]
  const annotation =
    parameter === undefined ? undefined : parameterAnnotation(parameter)
  return argument === undefined ||
    argument.type === "SpreadElement" ||
    annotation === undefined ||
    !someResolved(annotation.typeAnnotation, scope.types, isUnknownKeyword) ||
    !hasKnownArgumentEvidence(context, argument, scope)
    ? undefined
    : {
        argument,
        subject: `argument for parameter \`${subjectName}\` of \`${ownerName(owner)}\``,
      }
}

const isNestedAssertion = (node: ESTree.Node): boolean =>
  node.parent?.type === "TSAsExpression" ||
  node.parent?.type === "TSTypeAssertion"

/** `as const` and `<const>` keep the value's inferred type rather than replacing it. */
const isConstAssertion = (
  node: ESTree.TSAsExpression | ESTree.TSTypeAssertion
): boolean =>
  node.typeAnnotation.type === "TSTypeReference" &&
  node.typeAnnotation.typeName.type === "Identifier" &&
  node.typeAnnotation.typeName.name === "const"

export const noKnownValueWidening: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow an explicit `unknown`, `object`, `{}`, open dictionary, anonymous object or generic container type on a binding, property, return, assertion or type-guard argument whose value is already known, which throws that type away.",
    },
    schema: [],
    messages: {
      widening:
        "The explicit {{target}} type on {{subject}} throws away the type its value already has. Drop it and let inference keep that type, check the value with `satisfies`, or name an owner type.",
    },
  },
  createOnce(context) {
    const flows: Array<Flow> = []
    const calls: Array<ESTree.CallExpression> = []
    const flow = (
      subject: string,
      annotation: ESTree.TSTypeAnnotation | null | undefined,
      value: ESTree.Expression | null | undefined
    ): void => {
      if (
        annotation !== null &&
        annotation !== undefined &&
        value !== null &&
        value !== undefined
      ) {
        flows.push({ subject, annotation: annotation.typeAnnotation, value })
      }
    }
    const property = (
      node: ESTree.PropertyDefinition | ESTree.AccessorProperty
    ): void => {
      flow(
        `property \`${propertyName(context, node.key, node.computed)}\``,
        node.typeAnnotation,
        node.value
      )
    }
    const assertion = (
      node: ESTree.TSAsExpression | ESTree.TSTypeAssertion
    ): void => {
      if (!isNestedAssertion(node) && !isConstAssertion(node)) {
        flows.push({
          subject: "assertion",
          annotation: node.typeAnnotation,
          value: node.expression,
        })
      }
    }
    return {
      before() {
        flows.length = 0
        calls.length = 0
      },
      VariableDeclarator(node) {
        if (node.id.type === "Identifier") {
          flow(`binding \`${node.id.name}\``, node.id.typeAnnotation, node.init)
        }
      },
      AssignmentExpression(node) {
        if (node.operator === "=" && node.left.type === "Identifier") {
          const annotation = assignedAnnotation(context, node.left)
          if (annotation !== undefined) {
            flows.push({
              subject: `binding \`${node.left.name}\``,
              annotation,
              value: node.right,
            })
          }
        }
      },
      PropertyDefinition: property,
      AccessorProperty: property,
      ReturnStatement(node) {
        const found =
          node.argument === null
            ? undefined
            : returnFlow(nearestFunction(node), node.argument)
        if (found !== undefined) {
          flows.push(found)
        }
      },
      ArrowFunctionExpression(node) {
        const found =
          node.expression && node.body.type !== "BlockStatement"
            ? returnFlow(node, node.body)
            : undefined
        if (found !== undefined) {
          flows.push(found)
        }
      },
      TSAsExpression: assertion,
      TSTypeAssertion: assertion,
      CallExpression(node) {
        calls.push(node)
      },
      "Program:exit"(program) {
        const scope = collectTypeScope(program)
        const typed = typedVerdicts(context, flows, typedEvidence)
        for (const [index, found] of flows.entries()) {
          const target = verdict(context, found, scope, typed?.[index])
          if (target !== undefined) {
            context.report({
              node: found.value,
              messageId: "widening",
              data: { subject: found.subject, target },
            })
          }
        }
        for (const call of calls) {
          const guarded = guardedArgument(context, call, scope)
          if (guarded !== undefined) {
            context.report({
              node: guarded.argument,
              messageId: "widening",
              data: { subject: guarded.subject, target: "unknown" },
            })
          }
        }
      },
    }
  },
})
