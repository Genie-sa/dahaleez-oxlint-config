import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  contains,
  findInSubtree,
  functionName,
  nearestFunction,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { returnedValues } from "../internal/returns.ts"
import {
  isInsideFinalizer,
  isLogCall,
  sentinelOf,
} from "../internal/swallowed.ts"
import type { Sentinel } from "../internal/swallowed.ts"

const PREDICATE_NAME = /^(?:is|has|can|should|was|does)[A-Z]/u
const FALLIBLE_NAME =
  /^(?:try|safe|maybe)[A-Z]|Or(?:Empty|Null|Undefined|Default|Fallback|None)$/u

/** The catch keeps the failure: it reads the error, throws, or logs it. */
const recordsError = (context: Context, clause: ESTree.CatchClause): boolean =>
  context.sourceCode
    .getDeclaredVariables(clause)
    .some((variable) => variable.references.length > 0) ||
  findInSubtree(
    clause.body,
    (node) => node.type === "ThrowStatement" || isLogCall(context, node),
    { enterFunctions: false }
  ) !== undefined

/**
 * The sentinel is the function's contract, not a disguise: it returns the same
 * empty value on a normal path, it is a predicate answering `false`, or its
 * name (`tryParse`, `safeRead`, `readOrEmpty`) promises absence on failure.
 */
const isContractSentinel = (
  context: Context,
  clause: ESTree.CatchClause,
  sentinel: Sentinel
): boolean => {
  const fn = nearestFunction(clause)
  if (fn === undefined) {
    return false
  }
  const name = functionName(fn) ?? ""
  if (
    FALLIBLE_NAME.test(name) ||
    (sentinel === "false" && PREDICATE_NAME.test(name))
  ) {
    return true
  }
  const elsewhere = returnedValues(fn).filter(
    (value) => !contains(clause, value)
  )
  return elsewhere.some((value) => {
    const unwrapped = unwrapExpression(value)
    return (
      sentinelOf(context, unwrapped) === sentinel ||
      (sentinel === "false" &&
        unwrapped.type === "Literal" &&
        typeof unwrapped.value === "boolean")
    )
  })
}

const isLogStatement = (
  context: Context,
  statement: ESTree.Statement | ESTree.Directive
): boolean =>
  statement.type === "ExpressionStatement" &&
  isLogCall(context, statement.expression)

export const noSwallowedCatch: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        'Disallow a `catch` clause that swallows the error: empty but for a comment, only logging it, or returning an empty sentinel (`null`, `undefined`, `[]`, `{}`, `false`, `""`) without reading, logging or rethrowing it.',
    },
    schema: [],
    messages: {
      empty:
        "Handle the error or let it propagate: this `catch` holds only a comment, so the failure vanishes. Delete the `try`, or rethrow with `{ cause }`.",
      logOnly:
        "Rethrow after logging, return an explicit fallback, or recover: this `catch` only logs, so execution continues as if the operation had succeeded.",
      sentinel:
        "Report the error before returning `{{value}}`, rethrow it, or return a result type: an unreported `{{value}}` makes the failure indistinguishable from a real empty result.",
    },
  },
  createOnce(context) {
    return {
      CatchClause(node) {
        if (isInsideFinalizer(node)) {
          return
        }
        const statements = node.body.body.filter(
          (statement) => statement.type !== "EmptyStatement"
        )
        if (statements.length === 0) {
          if (context.sourceCode.getCommentsInside(node.body).length > 0) {
            context.report({ node, messageId: "empty" })
          }
          return
        }
        if (
          statements.every((statement) => isLogStatement(context, statement))
        ) {
          context.report({ node, messageId: "logOnly" })
          return
        }
        const last = statements.at(-1)
        const sentinel =
          last?.type === "ReturnStatement"
            ? sentinelOf(context, last.argument)
            : undefined
        if (
          last?.type === "ReturnStatement" &&
          sentinel !== undefined &&
          !recordsError(context, node) &&
          !isContractSentinel(context, node, sentinel)
        ) {
          context.report({
            node: last,
            messageId: "sentinel",
            data: {
              value:
                last.argument === null
                  ? "undefined"
                  : context.sourceCode.getText(last.argument),
            },
          })
        }
      },
    }
  },
})
