import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { unwrapChain } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { tsrsServices } from "../../../lib/tsrs.ts"
import type { TsrsFile, TsrsType } from "../../../lib/tsrs.ts"
import { importsEffect } from "../internal/globals.ts"

const EFFECT_TYPE_ID = "~effect/Effect"

const EFFECT_CONSTRUCTORS: ReadonlySet<string> = new Set([
  "annotateCurrentSpan",
  "die",
  "fail",
  "failCause",
  "failCauseSync",
  "failSync",
  "gen",
  "log",
  "logDebug",
  "logError",
  "logFatal",
  "logInfo",
  "logTrace",
  "logWarning",
  "promise",
  "sleep",
  "succeed",
  "suspend",
  "sync",
  "tryPromise",
])

const EFFECT_VALUES: ReadonlySet<string> = new Set([
  "interrupt",
  "never",
  "void",
  "yieldNow",
])

const DISCARDED_VALUES: ReadonlySet<ESTree.Node["type"]> = new Set([
  "AssignmentExpression",
  "UpdateExpression",
  "Literal",
  "TemplateLiteral",
  "YieldExpression",
])

/** A call to an Effect constructor, or a reference to an Effect constant, named through the `Effect` module. */
const isKnownEffect = (context: Context, expression: ESTree.Node): boolean => {
  const node = unwrapChain(expression)
  if (node.type === "CallExpression") {
    const ref = effectRef(context, node.callee)
    return ref?.module === "Effect" && EFFECT_CONSTRUCTORS.has(ref.member)
  }
  const ref = effectRef(context, node)
  return ref?.module === "Effect" && EFFECT_VALUES.has(ref.member)
}

const hasEffectProperty = (
  file: TsrsFile,
  types: ReadonlyArray<TsrsType>
): ReadonlyArray<boolean> =>
  file
    .batch(types.map((type) => type.getProperty.gen(EFFECT_TYPE_ID)))
    .map((symbol) => symbol !== undefined)

/** Whether each type is an Effect, or a union with an Effect member (`cond && Effect.log(…)`). */
const areEffects = (
  file: TsrsFile,
  types: ReadonlyArray<TsrsType | undefined>
): ReadonlyArray<boolean> => {
  const known = types.filter((type) => type !== undefined)
  const direct = hasEffectProperty(file, known)
  const unions = known.filter(
    (type, index) => direct[index] !== true && type.isUnionType()
  )
  const members = file
    .batch(unions.map((type) => type.getTypes.gen()))
    .map((list) => list ?? [])
  const memberIsEffect = hasEffectProperty(file, members.flat())
  const effects = new Set(known.filter((_, index) => direct[index] === true))
  let offset = 0
  for (const [index, union] of unions.entries()) {
    const count = members[index]?.length ?? 0
    if (memberIsEffect.slice(offset, offset + count).includes(true)) {
      effects.add(union)
    }
    offset += count
  }
  return types.map((type) => type !== undefined && effects.has(type))
}

/**
 * Uses tsrs types when available; without them, reports only direct calls to
 * `Effect` constructors (`Effect.log(…)`, `Effect.fail(…)`) and Effect
 * constants (`Effect.void`). Runs in files that import Effect.
 */
export const noFloatingEffect: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow an Effect as an expression statement, where it is neither yielded, returned nor run and so never executes.",
    },
    schema: [],
    messages: {
      noFloatingEffect:
        "This Effect never runs: `yield*` it inside `Effect.gen`, return it, or compose it into the surrounding pipeline.",
    },
  },
  createOnce(context) {
    let effectFile = false
    let statements: Array<ESTree.ExpressionStatement> = []
    return {
      before: () => {
        effectFile = false
        statements = []
        return context.sourceCode.text.includes("effect")
      },
      Program: () => {
        effectFile = importsEffect(context)
      },
      ExpressionStatement: (node) => {
        if (
          effectFile &&
          typeof node.directive !== "string" &&
          !DISCARDED_VALUES.has(node.expression.type)
        ) {
          statements.push(node)
        }
      },
      "Program:exit": () => {
        if (statements.length === 0) {
          return
        }
        const typed = tsrsServices(context)?.run((file) =>
          areEffects(
            file,
            file.typesOf(statements.map((statement) => statement.expression))
          )
        )
        for (const [index, statement] of statements.entries()) {
          const floats =
            typed === undefined
              ? isKnownEffect(context, statement.expression)
              : typed[index] === true
          if (floats) {
            context.report({
              node: statement.expression,
              messageId: "noFloatingEffect",
            })
          }
        }
      },
    }
  },
})
