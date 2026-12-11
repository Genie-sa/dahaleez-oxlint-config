import type { Context, ESTree } from "@oxlint/plugins"

import {
  ancestors,
  functionName,
  isFunctionNode,
  staticMemberName,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"

const FINALIZER_NAME = /^(?:cleanup|dispose|close|teardown|destroy|shutdown)/iu

/** Best-effort cleanup may swallow: code in a `finally`, or in a function named for teardown. */
export const isInsideFinalizer = (node: ESTree.Node): boolean => {
  let child = node
  for (const ancestor of ancestors(node)) {
    if (ancestor.type === "TryStatement" && ancestor.finalizer === child) {
      return true
    }
    if (
      isFunctionNode(ancestor) &&
      FINALIZER_NAME.test(functionName(ancestor) ?? "")
    ) {
      return true
    }
    child = ancestor
  }
  return false
}

const literalSentinel = (
  literal: Extract<ESTree.Node, { type: "Literal" }>
): Sentinel | undefined => {
  if ("regex" in literal) {
    return undefined
  }
  if (literal.value === null) {
    return "null"
  }
  if (literal.value === false) {
    return "false"
  }
  return literal.value === "" ? "string" : undefined
}

export type Sentinel =
  | "null"
  | "undefined"
  | "array"
  | "object"
  | "false"
  | "string"

/** The empty value a swallowed failure hides behind: `null`, `undefined`, `void 0`, `[]`, `{}`, `false`, `""`. */
export const sentinelOf = (
  context: Context,
  node: ESTree.Node | null | undefined
): Sentinel | undefined => {
  if (node === null || node === undefined) {
    return "undefined"
  }
  const value = unwrapExpression(node)
  switch (value.type) {
    case "Literal":
      return literalSentinel(value)
    case "TemplateLiteral":
      return value.expressions.length === 0 && value.quasis[0]?.value.raw === ""
        ? "string"
        : undefined
    case "Identifier":
      return isGlobalNamed(context, value, "undefined")
        ? "undefined"
        : undefined
    case "UnaryExpression":
      return value.operator === "void" && value.argument.type === "Literal"
        ? "undefined"
        : undefined
    case "ArrayExpression":
      return value.elements.length === 0 ? "array" : undefined
    case "ObjectExpression":
      return value.properties.length === 0 ? "object" : undefined
    default:
      return undefined
  }
}

const LOG_METHODS: ReadonlySet<string> = new Set([
  "debug",
  "error",
  "info",
  "log",
  "trace",
  "warn",
  "warning",
])

const LOGGER_NAME = /^(?:log|logger)$|Log(?:ger)?$/u

/** `console.error(…)`, `logger.warn(…)`, `this.log.info(…)`: a call that only writes a log line. */
export const isLogCall = (context: Context, node: ESTree.Node): boolean => {
  const call = unwrapExpression(node)
  if (call.type !== "CallExpression") {
    return false
  }
  const callee = unwrapExpression(call.callee)
  const method = staticMemberName(callee)
  if (
    callee.type !== "MemberExpression" ||
    method === undefined ||
    !LOG_METHODS.has(method)
  ) {
    return false
  }
  const receiver = unwrapExpression(callee.object)
  if (isGlobalNamed(context, receiver, "console")) {
    return true
  }
  const receiverName =
    receiver.type === "Identifier" ? receiver.name : staticMemberName(receiver)
  return receiverName !== undefined && LOGGER_NAME.test(receiverName)
}
