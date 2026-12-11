import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  ancestors,
  isFunctionNode,
  memberPropertyName,
  unwrapExpression,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { importedMember } from "../../../lib/imports.ts"
import { constInitializer, isGlobalNamed } from "../../../lib/scope.ts"
import { importsVitest } from "../internal/test-files.ts"

const TIMER_PROMISES: ReadonlySet<string> = new Set([
  "timers/promises",
  "node:timers/promises",
])
const TIMERS: ReadonlySet<string> = new Set(["timers", "node:timers"])
const SLEEP_NAMES: ReadonlySet<string> = new Set([
  "sleep",
  "delay",
  "wait",
  "pause",
  "timeout",
])
const TEST_GLOBALS: ReadonlyArray<string> = ["describe", "it", "test"]
const WAIT_WORDS = /setTimeout|sleep|delay|wait|pause|timeout/iu

/** `setTimeout`, `globalThis.setTimeout`, or `setTimeout` from `node:timers`. */
const isCallbackTimer = (context: Context, callee: ESTree.Node): boolean => {
  const unwrapped = unwrapExpression(callee)
  if (isGlobalNamed(context, unwrapped, "setTimeout")) {
    return true
  }
  if (
    unwrapped.type === "MemberExpression" &&
    memberPropertyName(unwrapped) === "setTimeout" &&
    isGlobalNamed(context, unwrapped.object, "globalThis")
  ) {
    return true
  }
  return importedMember(context, unwrapped, TIMERS) === "setTimeout"
}

const soleExpression = (fn: FunctionNode): ESTree.Node | undefined => {
  const { body } = fn
  if (body === null) {
    return undefined
  }
  if (body.type !== "BlockStatement") {
    return unwrapExpression(body)
  }
  const [only, ...rest] = body.body
  return rest.length === 0 && only?.type === "ExpressionStatement"
    ? unwrapExpression(only.expression)
    : undefined
}

/** `new Promise((resolve) => setTimeout(resolve, n))`: a promise only a timer settles. */
const isTimerPromise = (
  context: Context,
  node: ESTree.NewExpression
): boolean => {
  const [executor] = node.arguments
  if (
    !isGlobalNamed(context, node.callee, "Promise") ||
    !isFunctionNode(executor)
  ) {
    return false
  }
  const [resolve] = executor.params
  const settled = soleExpression(executor)
  const [settler] = settled?.type === "CallExpression" ? settled.arguments : []
  return (
    resolve?.type === "Identifier" &&
    settled?.type === "CallExpression" &&
    isCallbackTimer(context, settled.callee) &&
    settler?.type === "Identifier" &&
    settler.name === resolve.name
  )
}

const isNumeric = (
  context: Context,
  node: ESTree.Node | undefined
): boolean => {
  if (node === undefined || node.type === "SpreadElement") {
    return false
  }
  const value = unwrapExpression(node)
  if (value.type === "Literal") {
    return typeof value.value === "number"
  }
  const initializer =
    value.type === "Identifier" ? constInitializer(context, value) : undefined
  return initializer !== undefined && isNumeric(context, initializer)
}

/** `await sleep(100)`, `await delay(50)`: a sleep helper by name, given a duration, waited on. */
const isAwaitedSleep = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const callee = unwrapExpression(call.callee)
  const name =
    callee.type === "Identifier" ? callee.name : memberPropertyName(callee)
  return (
    name !== undefined &&
    SLEEP_NAMES.has(name) &&
    effectRef(context, callee) === undefined &&
    isNumeric(context, call.arguments[0]) &&
    unwrapExpression(call.parent).type === "AwaitExpression"
  )
}

const isTimerPromisesSleep = (
  context: Context,
  call: ESTree.CallExpression
): boolean =>
  importedMember(context, call.callee, TIMER_PROMISES) === "setTimeout"

/** Inside a `describe`/`it`/`test` callback under vitest's globals mode, where nothing is imported. */
const isInsideGlobalTest = (context: Context, node: ESTree.Node): boolean => {
  for (const ancestor of ancestors(node)) {
    if (ancestor.type !== "CallExpression") {
      continue
    }
    let root: ESTree.Node = unwrapExpression(ancestor.callee)
    while (root.type === "MemberExpression" || root.type === "CallExpression") {
      root = unwrapExpression(
        root.type === "MemberExpression" ? root.object : root.callee
      )
    }
    if (TEST_GLOBALS.some((name) => isGlobalNamed(context, root, name))) {
      return true
    }
  }
  return false
}

export const noFixedWaitInTests: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow fixed waits in vitest tests: a Promise only `setTimeout` settles, `setTimeout` from `node:timers/promises`, an awaited `sleep(n)`-style helper, and `waitForTimeout`.",
    },
    schema: [],
    messages: {
      fixedWait:
        "Wait on the condition instead of a fixed wait ({{wait}}): advance fake time with `vi.useFakeTimers()` and `vi.advanceTimersByTimeAsync`, or poll with `vi.waitFor` or `expect.poll`.",
    },
  },
  createOnce(context) {
    let inTestFile = false
    const applies = (node: ESTree.Node): boolean =>
      inTestFile || isInsideGlobalTest(context, node)
    return {
      before() {
        inTestFile = false
        return WAIT_WORDS.test(context.sourceCode.text)
      },
      Program(program) {
        inTestFile = importsVitest(program)
      },
      CallExpression(node) {
        let wait: string | undefined
        if (
          memberPropertyName(unwrapExpression(node.callee)) === "waitForTimeout"
        ) {
          wait = "waitForTimeout"
        } else if (isTimerPromisesSleep(context, node)) {
          wait = "setTimeout from timers/promises"
        } else if (isAwaitedSleep(context, node)) {
          wait = "a sleep helper"
        }
        if (wait !== undefined && applies(node)) {
          context.report({ node, messageId: "fixedWait", data: { wait } })
        }
      },
      NewExpression(node) {
        if (isTimerPromise(context, node) && applies(node)) {
          context.report({
            node,
            messageId: "fixedWait",
            data: { wait: "a Promise settled by setTimeout" },
          })
        }
      },
    }
  },
})
