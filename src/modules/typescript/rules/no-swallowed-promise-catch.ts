import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { isFunctionNode, rejectionHandler } from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { constInitializer } from "../../../lib/scope.ts"
import { isInsideFinalizer, sentinelOf } from "../internal/swallowed.ts"

const DISCARDING_NAMES: ReadonlySet<string> = new Set(["noop", "ignore"])

/** A handler whose whole result is a constant: it never reads the rejection. */
const returnsConstant = (context: Context, fn: FunctionNode): boolean => {
  const { body } = fn
  if (body === null) {
    return false
  }
  if (body.type !== "BlockStatement") {
    return sentinelOf(context, body) !== undefined || body.type === "Literal"
  }
  const [statement, ...rest] = body.body
  return (
    statement === undefined ||
    (rest.length === 0 &&
      statement.type === "ReturnStatement" &&
      (statement.argument === null ||
        statement.argument.type === "Literal" ||
        sentinelOf(context, statement.argument) !== undefined))
  )
}

const discardsRejection = (context: Context, handler: ESTree.Node): boolean => {
  if (isFunctionNode(handler)) {
    return returnsConstant(context, handler)
  }
  if (handler.type !== "Identifier") {
    return false
  }
  const value = constInitializer(context, handler)
  return (
    DISCARDING_NAMES.has(handler.name) ||
    (value !== undefined &&
      isFunctionNode(value) &&
      returnsConstant(context, value))
  )
}

export const noSwallowedPromiseCatch: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow a `.catch(handler)` or `.then(_, handler)` whose handler discards the rejection: it returns a constant, is empty, or is `noop`.",
    },
    schema: [],
    messages: {
      promiseCatch:
        "Handle the rejection or let it propagate: this handler discards it. Log it, recover from the specific failure, or move the call into `Effect.tryPromise` with a typed error.",
    },
  },
  createOnce(context) {
    return {
      before() {
        const { text } = context.sourceCode
        return text.includes("catch") || text.includes("then")
      },
      CallExpression(node) {
        const handler = rejectionHandler(node)
        if (
          handler !== undefined &&
          discardsRejection(context, handler) &&
          !isInsideFinalizer(node)
        ) {
          context.report({ node: handler, messageId: "promiseCatch" })
        }
      },
    }
  },
})
