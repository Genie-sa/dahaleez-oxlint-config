import type { Context, ESTree } from "@oxlint/plugins"

import {
  memberName,
  returnedExpression,
  unwrapChain,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { vitestName } from "./vitest-api.ts"

const HISTORY = new Set([
  "calls",
  "contexts",
  "instances",
  "invocationCallOrder",
  "lastCall",
  "results",
  "settledResults",
])
export const DEFAULT_RECORDERS: ReadonlySet<string> = new Set([
  "requests",
  "recordedRequests",
  "requestedChunks",
  "requestLog",
  "recordedCalls",
])
const SPY_MATCHERS = new Set([
  "toHaveBeenCalled",
  "toHaveBeenCalledOnce",
  "toHaveBeenCalledTimes",
  "toHaveBeenCalledWith",
  "toHaveBeenCalledExactlyOnceWith",
  "toHaveBeenLastCalledWith",
  "toHaveBeenNthCalledWith",
  "toHaveReturned",
  "toHaveReturnedTimes",
  "toHaveReturnedWith",
  "toHaveLastReturnedWith",
  "toHaveNthReturnedWith",
  "toHaveResolved",
  "toHaveResolvedTimes",
  "toHaveResolvedWith",
  "toHaveLastResolvedWith",
  "toHaveNthResolvedWith",
])

const observes = (
  node: ESTree.Node,
  matcher: string,
  recorders: ReadonlySet<string>
): boolean => {
  const path: Array<string> = []
  let value = unwrapChain(node)
  while (value.type === "MemberExpression") {
    path.push(memberName(value) ?? "[]")
    value = unwrapChain(value.object)
  }
  if (value.type !== "Identifier" || path.includes("current")) {
    return false
  }
  path.push(value.name)
  const [last, owner] = path
  return (
    SPY_MATCHERS.has(matcher) ||
    path.some(
      (name, index) => HISTORY.has(name) && path[index + 1] === "mock"
    ) ||
    ((last === "length" || last === "size") && recorders.has(owner ?? "")) ||
    (matcher === "toHaveLength" && recorders.has(last ?? ""))
  )
}

const callbackValue = (callback: FunctionNode): ESTree.Node | undefined => {
  const body = callback.body
  if (
    body?.type === "BlockStatement" &&
    body.body.length === 1 &&
    body.body[0]?.type === "ExpressionStatement"
  ) {
    return unwrapChain(body.body[0].expression)
  }
  return returnedExpression(callback)
}

export const pollsRecorder = (
  callback: FunctionNode,
  member: ESTree.MemberExpression,
  recorders: ReadonlySet<string>
): boolean => {
  const value = callbackValue(callback)
  const matcher =
    memberName(member) === "not" && member.parent.type === "MemberExpression"
      ? member.parent
      : member
  return (
    value !== undefined && observes(value, memberName(matcher) ?? "", recorders)
  )
}

export const waitsForRecorder = (
  context: Context,
  callback: FunctionNode,
  recorders: ReadonlySet<string>
): boolean => {
  const value = callbackValue(callback)
  if (
    value?.type !== "CallExpression" ||
    value.callee.type !== "MemberExpression"
  ) {
    return false
  }
  const { object } = value.callee
  const subject =
    object.type === "MemberExpression" && memberName(object) === "not"
      ? object.object
      : object
  if (
    subject.type !== "CallExpression" ||
    vitestName(context, subject.callee) !== "expect"
  ) {
    return false
  }
  const [target] = subject.arguments
  return (
    target !== undefined &&
    observes(target, memberName(value.callee) ?? "", recorders)
  )
}
