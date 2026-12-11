import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  isFunctionNode,
  nearestFunction,
  staticMemberName,
  unwrapChain,
} from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { importOf } from "../../../lib/imports.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"
import { effectGenerator } from "../internal/effect-fn.ts"

/** Names that read as a delay when called on their own: `sleep(100)`, `await pause(1000)`. */
const BARE_SLEEP_NAMES = /^(?:sleep|delay|wait|backoff|pause)$|^sleep[A-Z]/u
/** Names that read as a delay when called as a method; `wait` and `pause` are left out, since `child.wait()` and `stream.pause()` are not timers. */
const METHOD_SLEEP_NAMES = /^(?:sleep|delay|backoff)$|^sleep[A-Z]/u
const ATTEMPT_NAMES = /attempt|retr(y|ies)|tries|backoff/iu
const SLEEP = new Set(["sleep"])
const TIMER_PROMISE_MODULES: ReadonlySet<string> = new Set([
  "node:timers/promises",
  "timers/promises",
])

type Loop =
  | ESTree.WhileStatement
  | ESTree.DoWhileStatement
  | ESTree.ForStatement

type LoopSlot = "body" | "head"

const isLoop = (node: ESTree.Node): node is Loop =>
  node.type === "WhileStatement" ||
  node.type === "DoWhileStatement" ||
  node.type === "ForStatement"

const isPromiseExecutor = (context: Context, fn: ESTree.Node): boolean => {
  const { parent } = fn
  return (
    parent?.type === "NewExpression" &&
    parent.arguments[0] === fn &&
    isGlobalNamed(context, parent.callee, "Promise")
  )
}

/** A `for` init runs once, so it is neither the body nor the head. */
const slotOf = (loop: Loop, child: ESTree.Node): LoopSlot | undefined => {
  if (child === loop.body) {
    return "body"
  }
  return child === loop.test ||
    (loop.type === "ForStatement" && child === loop.update)
    ? "head"
    : undefined
}

/**
 * The loops within the function around `node` that hold it in `slot`,
 * innermost first. A delay inside a `new Promise` executor still delays the
 * loop, so `throughPromiseExecutors` climbs past it.
 */
const loopsHolding = (
  context: Context,
  node: ESTree.Node,
  slot: LoopSlot,
  throughPromiseExecutors: boolean
): ReadonlyArray<Loop> => {
  const loops: Array<Loop> = []
  let child = node
  for (let parent = node.parent; parent !== null; parent = parent.parent) {
    if (
      isFunctionNode(parent) &&
      !(throughPromiseExecutors && isPromiseExecutor(context, parent))
    ) {
      return loops
    }
    if (isLoop(parent) && slotOf(parent, child) === slot) {
      loops.push(parent)
    }
    child = parent
  }
  return loops
}

/** `setTimeout` from `node:timers/promises`, imported by name or read off the module. */
const isTimerPromiseSetTimeout = (
  context: Context,
  callee: ESTree.Node
): boolean => {
  if (callee.type === "Identifier") {
    const binding = importOf(context, callee)
    return (
      binding !== undefined &&
      TIMER_PROMISE_MODULES.has(binding.source) &&
      binding.imported === "setTimeout"
    )
  }
  if (
    callee.type !== "MemberExpression" ||
    staticMemberName(callee) !== "setTimeout" ||
    callee.object.type !== "Identifier"
  ) {
    return false
  }
  const binding = importOf(context, callee.object)
  return (
    binding !== undefined &&
    TIMER_PROMISE_MODULES.has(binding.source) &&
    (binding.imported === undefined || binding.imported === "default")
  )
}

const isDelay = (context: Context, call: ESTree.CallExpression): boolean => {
  const callee = unwrapChain(call.callee)
  if (
    isEffectMember(context, callee, "Effect", SLEEP) ||
    isGlobalNamed(context, callee, "setTimeout") ||
    isTimerPromiseSetTimeout(context, callee)
  ) {
    return true
  }
  if (callee.type === "Identifier") {
    return BARE_SLEEP_NAMES.test(callee.name)
  }
  const method = staticMemberName(callee)
  return method !== undefined && METHOD_SLEEP_NAMES.test(method)
}

const runsForever = (loop: Loop): boolean =>
  loop.test === null ||
  (loop.test.type === "Literal" && loop.test.value === true)

export const noHandRolledRetryLoop: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow hand-rolled retry and polling loops that sleep between attempts.",
    },
    schema: [],
    messages: {
      retryLoop:
        'Replace this retry loop with `Effect.retry` and a bounded `Schedule`: `Schedule.exponential("200 millis").pipe(Schedule.jittered, Schedule.upTo({ times: 4 }))`.',
      pollingLoop:
        "Replace this polling loop with `Effect.repeat(Schedule.spaced(…))`, or `Effect.retry({ while, schedule })`, so `TestClock` can drive it.",
    },
  },
  createOnce(context) {
    const delayed = new Set<Loop>()
    const counted = new Set<Loop>()
    const catchesAndContinues = new Set<Loop>()
    const exitingCatches = new Set<ESTree.CatchClause>()

    const markEnclosing = (
      loops: ReadonlyArray<Loop>,
      marked: Set<Loop>
    ): void => {
      for (const loop of loops) {
        marked.add(loop)
      }
    }

    const markExitingCatches = (node: ESTree.Node): void => {
      for (let parent = node.parent; parent !== null; parent = parent.parent) {
        if (isFunctionNode(parent)) {
          return
        }
        if (parent.type === "CatchClause") {
          exitingCatches.add(parent)
        }
      }
    }

    const checkLoop = (loop: Loop): void => {
      if (
        !delayed.has(loop) ||
        !(
          runsForever(loop) ||
          counted.has(loop) ||
          catchesAndContinues.has(loop)
        )
      ) {
        return
      }
      const fn = nearestFunction(loop)
      const inEffectGenerator =
        fn?.parent.type === "CallExpression" &&
        effectGenerator(context, fn.parent) === fn
      context.report({
        node: loop,
        messageId: inEffectGenerator ? "pollingLoop" : "retryLoop",
      })
    }

    return {
      before() {
        delayed.clear()
        counted.clear()
        catchesAndContinues.clear()
        exitingCatches.clear()
      },
      CallExpression(node) {
        if (isDelay(context, node)) {
          // why: a delay paces the loop it sits in; marking outer loops too reports nested loops twice.
          markEnclosing(
            loopsHolding(context, node, "body", true).slice(0, 1),
            delayed
          )
        }
      },
      Identifier(node) {
        if (ATTEMPT_NAMES.test(node.name)) {
          markEnclosing(loopsHolding(context, node, "head", false), counted)
        }
      },
      ThrowStatement: markExitingCatches,
      ReturnStatement: markExitingCatches,
      "CatchClause:exit"(node) {
        if (!exitingCatches.has(node)) {
          markEnclosing(
            loopsHolding(context, node, "body", false),
            catchesAndContinues
          )
        }
      },
      "WhileStatement:exit": checkLoop,
      "DoWhileStatement:exit": checkLoop,
      "ForStatement:exit": checkLoop,
    }
  },
})
