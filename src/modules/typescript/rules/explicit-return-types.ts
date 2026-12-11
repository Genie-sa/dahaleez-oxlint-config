import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  isFunctionNode,
  staticMemberName,
  unwrapExpression,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { variableOf } from "../../../lib/scope.ts"
import type { TsrsFile } from "../../../lib/tsrs.ts"
import { returnedValues, returnsJsx } from "../internal/returns.ts"
import { isOverloadImplementation } from "../internal/signatures.ts"
import {
  isEffectTypeProperties,
  propertyNames,
  typedVerdicts,
} from "../internal/typed.ts"

interface Candidate {
  readonly fn: FunctionNode
  readonly name: string
  readonly node: ESTree.Node
  readonly values: ReadonlyArray<ESTree.Expression>
}

/** Effect members that run an Effect or unwrap a value, so their result is not Effect code. */
const PLAIN_RESULT = /^(?:run|getOr|is[A-Z])|Sync$/u

/** Without types: `Effect.gen(…)`, `Layer.effect(…)`, `Stream.make(…)`, `Effect.void`, or a `.pipe(…)` on one. */
const isEffectExpression = (context: Context, node: ESTree.Node): boolean => {
  const value = unwrapExpression(node)
  if (value.type !== "CallExpression") {
    const ref = effectRef(context, value)
    return ref !== undefined && !PLAIN_RESULT.test(ref.member)
  }
  const callee = unwrapExpression(value.callee)
  if (callee.type === "CallExpression") {
    return isEffectExpression(context, callee)
  }
  if (
    callee.type === "MemberExpression" &&
    staticMemberName(callee) === "pipe"
  ) {
    return isEffectExpression(context, callee.object)
  }
  const ref = effectRef(context, callee)
  return ref !== undefined && !PLAIN_RESULT.test(ref.member)
}

const functionValue = (
  node: ESTree.Node | null | undefined
): FunctionNode | undefined => {
  const value =
    node === null || node === undefined ? undefined : unwrapExpression(node)
  return value !== undefined && isFunctionNode(value) ? value : undefined
}

const declaredFunction = (
  declarator: ESTree.VariableDeclarator
): FunctionNode | undefined =>
  declarator.id.type === "Identifier" &&
  (declarator.id.typeAnnotation ?? null) === null
    ? functionValue(declarator.init)
    : undefined

/** Every Effect value the function returns has a `~effect/` property: Effect, Layer, Stream, Schema, Option. */
const returnsEffects = (
  file: TsrsFile,
  candidates: ReadonlyArray<Candidate>
): ReadonlyArray<boolean | undefined> => {
  const names = propertyNames(
    file,
    file.typesOf(candidates.flatMap(({ values }) => values))
  )
  let next = 0
  return candidates.map(({ values }) => {
    const own = names.slice(next, next + values.length)
    next += values.length
    if (
      own.length === 0 ||
      own.some((properties) => properties === undefined)
    ) {
      return undefined
    }
    return own.every((properties) => isEffectTypeProperties(properties))
  })
}

export const explicitReturnTypes: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require an explicit return type on exported functions, except components (a function returning JSX) and functions returning Effect code (an Effect, Layer, Stream, Schema or other `~effect/` type), whose inferred types carry the contract.",
    },
    schema: [],
    messages: {
      missingReturnType:
        "Annotate the return type of `{{name}}`: an exported function's return type is its contract, so a change in the body should fail here rather than at every caller. Components and functions returning Effect code are exempt.",
    },
  },
  createOnce(context) {
    const candidates: Array<Candidate> = []
    const seen = new Set<FunctionNode>()
    const consider = (
      fn: FunctionNode | undefined,
      name: string,
      node: ESTree.Node
    ): void => {
      if (
        fn === undefined ||
        seen.has(fn) ||
        (fn.returnType ?? null) !== null ||
        isOverloadImplementation(fn) ||
        returnsJsx(fn)
      ) {
        return
      }
      seen.add(fn)
      candidates.push({ fn, name, node, values: returnedValues(fn) })
    }
    const considerDeclaration = (
      declaration: ESTree.Node | null | undefined
    ): void => {
      if (
        declaration?.type === "FunctionDeclaration" ||
        declaration?.type === "TSDeclareFunction"
      ) {
        consider(
          declaration,
          declaration.id?.name ?? "default",
          declaration.id ?? declaration
        )
      } else if (declaration?.type === "VariableDeclaration") {
        for (const declarator of declaration.declarations) {
          const name =
            declarator.id.type === "Identifier" ? declarator.id.name : ""
          consider(declaredFunction(declarator), name, declarator.id)
        }
      }
    }
    const considerLocal = (local: ESTree.ModuleExportName): void => {
      if (local.type !== "Identifier") {
        return
      }
      const [definition] = variableOf(context, local)?.defs ?? []
      const node = definition?.node
      if (node?.type === "FunctionDeclaration") {
        consider(node, local.name, local)
      } else if (
        node?.type === "VariableDeclarator" &&
        node.parent.type === "VariableDeclaration" &&
        node.parent.kind === "const"
      ) {
        consider(declaredFunction(node), local.name, local)
      }
    }
    return {
      before() {
        candidates.length = 0
        seen.clear()
        return context.sourceCode.text.includes("export")
      },
      ExportNamedDeclaration(node) {
        considerDeclaration(node.declaration)
        if (node.source === null) {
          for (const specifier of node.specifiers) {
            considerLocal(specifier.local)
          }
        }
      },
      ExportDefaultDeclaration(node) {
        const { declaration } = node
        if (declaration.type === "FunctionDeclaration") {
          considerDeclaration(declaration)
        } else {
          consider(functionValue(declaration), "default", declaration)
        }
      },
      "Program:exit"() {
        const typed = typedVerdicts(context, candidates, returnsEffects)
        for (const [index, candidate] of candidates.entries()) {
          const isEffect =
            typed?.[index] ??
            (candidate.values.length > 0 &&
              candidate.values.every((value) =>
                isEffectExpression(context, value)
              ))
          if (!isEffect) {
            context.report({
              node: candidate.node,
              messageId: "missingReturnType",
              data: { name: candidate.name },
            })
          }
        }
      },
    }
  },
})
