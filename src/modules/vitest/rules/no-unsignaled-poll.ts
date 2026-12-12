import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  findInSubtree,
  isFunctionNode,
  memberName,
  returnedExpression,
  unwrapChain,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { stringListOption } from "../../../lib/options.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"
import {
  isBlindLoop,
  isEmptyResolve,
  isYieldStatement,
} from "../internal/manual-waits.ts"
import type { Loop } from "../internal/manual-waits.ts"
import {
  DEFAULT_RECORDERS,
  pollsRecorder,
  waitsForRecorder,
} from "../internal/recorder-polls.ts"
import { importsVitest, isInsideGlobalTest } from "../internal/test-files.ts"
import { localValue, viMethod, vitestName } from "../internal/vitest-api.ts"

/** Unknown calls can throw, reject, or assert. A plain read or comparison cannot ask waitFor to retry. */
const isPlainRead = (context: Context, node: ESTree.Node): boolean => {
  const value = unwrapChain(node)
  switch (value.type) {
    case "Identifier":
    case "Literal":
    case "BinaryExpression":
      return true
    case "UnaryExpression":
      return value.operator === "!" || isPlainRead(context, value.argument)
    case "LogicalExpression":
    case "ConditionalExpression":
    case "MemberExpression":
      return (
        findInSubtree(value, (part) => part.type === "CallExpression") ===
        undefined
      )
    case "CallExpression":
      return (
        isEmptyResolve(context, value) ||
        isGlobalNamed(context, value.callee, "Boolean")
      )
    default:
      return false
  }
}

const neverRetries = (context: Context, fn: FunctionNode): boolean => {
  const { body } = fn
  if (body === null) {
    return false
  }
  if (body.type !== "BlockStatement") {
    return isPlainRead(context, body)
  }
  return body.body.every((statement) => {
    if (statement.type === "ReturnStatement") {
      return (
        statement.argument === null || isPlainRead(context, statement.argument)
      )
    }
    return (
      statement.type === "ExpressionStatement" &&
      isPlainRead(context, statement.expression)
    )
  })
}

const constantResult = (context: Context, node: ESTree.Node): boolean => {
  const value = localValue(context, node)
  return (
    value.type === "Literal" ||
    isGlobalNamed(context, value, "undefined") ||
    isEmptyResolve(context, value)
  )
}

/** waitUntil needs a returned value, even when the callback contains an assertion. */
const lacksCondition = (context: Context, fn: FunctionNode): boolean => {
  const { body } = fn
  if (body === null) {
    return false
  }
  const result = returnedExpression(fn)
  if (result !== undefined) {
    return constantResult(context, result)
  }
  return (
    findInSubtree(
      body,
      (node) => node.type === "ReturnStatement" && node.argument !== null,
      { enterFunctions: false }
    ) === undefined
  )
}

const isExpectPoll = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const callee = localValue(context, call.callee)
  return (
    callee.type === "MemberExpression" &&
    memberName(callee) === "poll" &&
    vitestName(context, callee.object) === "expect"
  )
}

export const noUnsignaledPoll: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require a completion signal for Vitest polling and disallow polling spy history, request counts or repeated scheduler yields as waits.",
    },
    schema: [
      {
        type: "object",
        properties: {
          recorderNames: {
            type: "array",
            items: { type: "string" },
            uniqueItems: true,
            default: [...DEFAULT_RECORDERS],
            description:
              "Names of collections that record calls or requests. Replaces the default list.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      waitFor:
        "Use `vi.waitUntil` for a predicate or assert inside `vi.waitFor`. Returning false still completes `vi.waitFor`.",
      waitUntil:
        "Return a condition that changes when the operation finishes, or use `vi.waitFor` with an assertion.",
      missingMatcher:
        "Chain a matcher such as `.toBe(true)` to `expect.poll` and await the assertion.",
      constantPoll:
        "Read live state inside `expect.poll` or use a regular assertion for a constant value.",
      recorder:
        "Await the operation or its completion event, then assert on the recorded calls. A spy count can change before the operation finishes.",
      repeatedYield:
        "Wait for the operation's promise or event, or use `await expect.poll(readState).toBe(expected)` instead of counting scheduler turns.",
    },
  },
  createOnce(context) {
    let inTestFile = false
    let recorders = DEFAULT_RECORDERS
    const checkPoll = (
      node: ESTree.CallExpression,
      first: ESTree.Node
    ): void => {
      const { parent } = node
      if (
        parent.type === "AwaitExpression" ||
        parent.type === "ReturnStatement" ||
        parent.type === "ArrowFunctionExpression"
      ) {
        context.report({ node, messageId: "missingMatcher" })
        return
      }
      if (parent.type === "MemberExpression") {
        const callback = localValue(context, first)
        if (!isFunctionNode(callback)) {
          return
        }
        if (pollsRecorder(callback, parent, recorders)) {
          context.report({ node, messageId: "recorder" })
          return
        }
        const result = returnedExpression(callback)
        if (result !== undefined && constantResult(context, result)) {
          context.report({ node, messageId: "constantPoll" })
        }
      }
    }

    const checkStatements = (
      node: ESTree.BlockStatement | ESTree.Program
    ): void => {
      let consecutive = 0
      for (const statement of node.body) {
        if (!isYieldStatement(context, statement)) {
          consecutive = 0
          continue
        }
        consecutive += 1
        if (
          consecutive === 2 &&
          (inTestFile || isInsideGlobalTest(context, statement))
        ) {
          context.report({ node: statement, messageId: "repeatedYield" })
        }
      }
    }

    const checkLoop = (loop: Loop): void => {
      const body =
        loop.body.type === "BlockStatement" ? loop.body.body : [loop.body]
      const [only] = body
      if (
        body.length === 1 &&
        only !== undefined &&
        isBlindLoop(context, loop) &&
        isYieldStatement(context, only) &&
        (inTestFile || isInsideGlobalTest(context, loop))
      ) {
        context.report({ node: loop, messageId: "repeatedYield" })
      }
    }

    return {
      before() {
        inTestFile = false
        const names = stringListOption(context, "recorderNames")
        recorders = names === undefined ? DEFAULT_RECORDERS : new Set(names)
        const { text } = context.sourceCode
        return (
          /waitFor|waitUntil|poll/u.test(text) ||
          (/await|yield/u.test(text) &&
            /vitest|\b(?:it|test|suite|describe)\b/u.test(text))
        )
      },
      Program(node) {
        inTestFile = importsVitest(node)
        checkStatements(node)
      },
      BlockStatement: checkStatements,
      WhileStatement: checkLoop,
      DoWhileStatement: checkLoop,
      ForStatement: checkLoop,
      CallExpression(node) {
        const [first] = node.arguments
        if (first === undefined) {
          return
        }
        if (isExpectPoll(context, node)) {
          checkPoll(node, first)
          return
        }
        const method = viMethod(context, node.callee)
        if (method !== "waitFor" && method !== "waitUntil") {
          return
        }
        const callback = localValue(context, first)
        if (!isFunctionNode(callback)) {
          return
        }
        if (
          method === "waitFor" &&
          waitsForRecorder(context, callback, recorders)
        ) {
          context.report({ node, messageId: "recorder" })
          return
        }
        const missing =
          method === "waitFor"
            ? neverRetries(context, callback)
            : lacksCondition(context, callback)
        if (missing) {
          context.report({ node, messageId: method })
        }
      },
    }
  },
})
