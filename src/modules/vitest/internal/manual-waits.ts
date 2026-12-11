import type { Context, ESTree } from "@oxlint/plugins"

import {
  isFunctionNode,
  memberName,
  returnedExpression,
  unwrapChain,
} from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { importedMember } from "../../../lib/imports.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"

const TIMER_PROMISES: ReadonlySet<string> = new Set([
  "timers/promises",
  "node:timers/promises",
])
const EFFECT_YIELDS: ReadonlySet<string> = new Set(["yieldNow", "yieldNowWith"])
const TICKS: ReadonlyArray<string> = ["setImmediate", "queueMicrotask"]

const isTick = (context: Context, node: ESTree.Node): boolean =>
  TICKS.some((name) => isGlobalNamed(context, node, name)) ||
  (node.type === "MemberExpression" &&
    memberName(node) === "nextTick" &&
    isGlobalNamed(context, node.object, "process"))

/** `new Promise(setImmediate)` or `new Promise(done => queueMicrotask(done))`. */
const isTickPromise = (
  context: Context,
  node: ESTree.NewExpression
): boolean => {
  const [executor] = node.arguments
  if (
    executor === undefined ||
    !isGlobalNamed(context, node.callee, "Promise")
  ) {
    return false
  }
  if (!isFunctionNode(executor)) {
    return isTick(context, executor)
  }
  const [resolve] = executor.params
  const body = returnedExpression(executor)
  const [settler] = body?.type === "CallExpression" ? body.arguments : []
  return (
    resolve?.type === "Identifier" &&
    body?.type === "CallExpression" &&
    isTick(context, body.callee) &&
    settler?.type === "Identifier" &&
    settler.name === resolve.name
  )
}

export const isEmptyResolve = (
  context: Context,
  node: ESTree.Node
): boolean => {
  if (node.type !== "CallExpression") {
    return false
  }
  const callee = unwrapChain(node.callee)
  const [arg] = node.arguments
  return (
    callee.type === "MemberExpression" &&
    memberName(callee) === "resolve" &&
    isGlobalNamed(context, callee.object, "Promise") &&
    (arg === undefined ||
      arg.type === "Literal" ||
      isGlobalNamed(context, arg, "undefined"))
  )
}

/** A yield of one event-loop turn, without waiting for a particular task or event. */
export const isYieldStatement = (
  context: Context,
  statement: ESTree.Node
): boolean => {
  if (statement.type !== "ExpressionStatement") {
    return false
  }
  const { expression } = statement
  if (
    expression.type === "YieldExpression" &&
    expression.delegate &&
    expression.argument !== null
  ) {
    const target = unwrapChain(expression.argument)
    return isEffectMember(
      context,
      target.type === "CallExpression" ? target.callee : target,
      "Effect",
      EFFECT_YIELDS
    )
  }
  if (expression.type !== "AwaitExpression") {
    return false
  }
  const value = unwrapChain(expression.argument)
  if (value.type === "NewExpression") {
    return isTickPromise(context, value)
  }
  if (value.type === "CallExpression") {
    return (
      isEmptyResolve(context, value) ||
      importedMember(context, value.callee, TIMER_PROMISES) === "setImmediate"
    )
  }
  return value.type === "Literal" || isGlobalNamed(context, value, "undefined")
}

export type Loop =
  | ESTree.ForStatement
  | ESTree.WhileStatement
  | ESTree.DoWhileStatement

const readsClock = (context: Context, node: ESTree.Node): boolean =>
  node.type === "CallExpression" &&
  node.callee.type === "MemberExpression" &&
  memberName(node.callee) === "now" &&
  (isGlobalNamed(context, node.callee.object, "Date") ||
    isGlobalNamed(context, node.callee.object, "performance"))

/** A deadline alone says nothing about completion. Leave compound conditions with state checks alone. */
const checksDeadline = (
  context: Context,
  test: ESTree.BinaryExpression | ESTree.PrivateInExpression
): boolean => {
  const { left, right } = test
  if (
    (test.operator !== "<" && test.operator !== "<=") ||
    (right.type !== "Identifier" && right.type !== "Literal")
  ) {
    return false
  }
  return (
    readsClock(context, left) ||
    (left.type === "BinaryExpression" &&
      left.operator === "-" &&
      left.right.type === "Identifier" &&
      readsClock(context, left.left))
  )
}

/** Restrict counted loops to tests of the counter itself. A state check can be a real signal. */
export const isBlindLoop = (context: Context, loop: Loop): boolean => {
  const { test } = loop
  if (test === null || test.type === "UpdateExpression") {
    return true
  }
  if (test.type === "Literal") {
    return Boolean(test.value)
  }
  if (test.type !== "BinaryExpression") {
    return false
  }
  if (checksDeadline(context, test)) {
    return true
  }
  if (test.right.type !== "Literal") {
    return false
  }
  if (test.left.type === "UpdateExpression") {
    return true
  }
  if (loop.type !== "ForStatement" || test.left.type !== "Identifier") {
    return false
  }
  const { update } = loop
  if (update?.type === "UpdateExpression") {
    return (
      update.argument.type === "Identifier" &&
      update.argument.name === test.left.name
    )
  }
  return (
    update?.type === "AssignmentExpression" &&
    (update.operator === "+=" || update.operator === "-=") &&
    update.left.type === "Identifier" &&
    update.left.name === test.left.name
  )
}
