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
import { isGlobalNamed, variableOf } from "../../../lib/scope.ts"
import { importsVitest, isInsideGlobalTest } from "../internal/test-files.ts"
import { numberValue } from "../internal/test-options.ts"
import { localValue, viMethod, vitestName } from "../internal/vitest-api.ts"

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
    (isGlobalNamed(context, unwrapped.object, "globalThis") ||
      isGlobalNamed(context, unwrapped.object, "window"))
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
  const handler = isFunctionNode(settler) ? soleExpression(settler) : undefined
  const callback = handler?.type === "CallExpression" ? handler.callee : settler
  return (
    resolve?.type === "Identifier" &&
    settled?.type === "CallExpression" &&
    isCallbackTimer(context, settled.callee) &&
    callback?.type === "Identifier" &&
    callback.name === resolve.name &&
    variableOf(context, callback) === variableOf(context, resolve)
  )
}

/** A direct fake-clock setup in this block controls the timer until real timers are restored. */
const hasFakeClock = (context: Context, node: ESTree.Node): boolean => {
  let statement = node
  for (const parent of ancestors(node)) {
    if (isFunctionNode(parent)) {
      return false
    }
    if (parent.type === "BlockStatement" || parent.type === "Program") {
      const last = parent.body.findLast((step) => {
        if (
          step.end > statement.start ||
          step.type !== "ExpressionStatement" ||
          step.expression.type !== "CallExpression"
        ) {
          return false
        }
        const method = viMethod(context, step.expression.callee)
        return method === "useFakeTimers" || method === "useRealTimers"
      })
      if (
        last?.type === "ExpressionStatement" &&
        last.expression.type === "CallExpression"
      ) {
        return (
          viMethod(context, last.expression.callee) === "useFakeTimers" &&
          last.expression.arguments.length === 0
        )
      }
    }
    statement = parent
  }
  return false
}

const liveSleep = (context: Context, call: ESTree.CallExpression): boolean => {
  const ref = effectRef(context, call.callee)
  if (ref?.module !== "Effect" || ref.member !== "sleep") {
    return false
  }
  for (const parent of ancestors(call)) {
    if (parent.type !== "CallExpression") {
      continue
    }
    let callee = localValue(context, parent.callee)
    while (callee.type === "MemberExpression") {
      const name = memberPropertyName(callee)
      if (name === "live" || name === "scopedLive") {
        const runner = vitestName(context, callee.object)
        return runner === "it" || runner === "test"
      }
      callee = callee.object
    }
  }
  return false
}

/** `await sleep(100)`, `await delay(50)`: a sleep helper by name, given a duration, waited on. */
const isAwaitedSleep = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const callee = unwrapExpression(call.callee)
  const name =
    callee.type === "Identifier" ? callee.name : memberPropertyName(callee)
  const [duration] = call.arguments
  return (
    name !== undefined &&
    SLEEP_NAMES.has(name) &&
    effectRef(context, callee) === undefined &&
    duration !== undefined &&
    (numberValue(context, duration) !== undefined ||
      (callee.type === "MemberExpression" &&
        ((name === "sleep" && isGlobalNamed(context, callee.object, "Bun")) ||
          (name === "wait" &&
            (isGlobalNamed(context, callee.object, "scheduler") ||
              importedMember(context, callee.object, TIMER_PROMISES) ===
                "scheduler"))))) &&
    unwrapExpression(call.parent).type === "AwaitExpression"
  )
}

const isTimerPromisesSleep = (
  context: Context,
  call: ESTree.CallExpression
): boolean =>
  importedMember(context, call.callee, TIMER_PROMISES) === "setTimeout"

export const noFixedWaitInTests: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow fixed waits in vitest tests: a Promise only `setTimeout` settles, `setTimeout` from `node:timers/promises`, an awaited `sleep(n)`-style helper, `waitForTimeout` and `Effect.sleep` in live tests.",
    },
    schema: [],
    messages: {
      liveSleep:
        "Use `it.effect` with `TestClock` or wait for the operation to complete instead of sleeping in a live test.",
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
        if (liveSleep(context, node)) {
          context.report({ node, messageId: "liveSleep" })
          return
        }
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
        if (
          isTimerPromise(context, node) &&
          applies(node) &&
          !hasFakeClock(context, node)
        ) {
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
