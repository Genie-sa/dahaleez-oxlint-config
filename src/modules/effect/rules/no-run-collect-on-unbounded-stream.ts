import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { findInSubtree } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { resolveConst } from "../internal/bindings.ts"
import {
  isPipeFunction,
  isPipeMethodCall,
  pipeline,
} from "../internal/layers-pipe.ts"

const ENDLESS_SOURCES = new Set([
  "fromEventListener",
  "fromPubSub",
  "fromPubSubTake",
  "fromQueue",
  "iterate",
  "tick",
])
const NEVER = new Set(["never"])
const FOREVER = new Set(["forever"])
const FROM_SCHEDULE = new Set(["fromSchedule"])
const REPEAT = new Set(["repeat"])
const COLLECTORS = new Set([
  "runCollect",
  "runCount",
  "runFold",
  "runFoldEffect",
  "runLast",
  "runSum",
])
const TERMINATORS = new Set([
  "haltWhen",
  "interruptWhen",
  "take",
  "takeUntil",
  "takeUntilEffect",
  "takeWhile",
  "takeWhileEffect",
  "takeWhileFilter",
  "timeout",
  "timeoutOrElse",
])
/** Data-first operators whose output ends exactly when their input does. */
const TRANSPARENT = new Set([
  "buffer",
  "changes",
  "filter",
  "filterEffect",
  "filterMap",
  "flatMap",
  "map",
  "mapAccum",
  "mapArray",
  "mapEffect",
  "provide",
  "rechunk",
  "scan",
  "tap",
  "tapError",
  "withSpan",
])
const SCHEDULE_BOUNDS = new Set(["duration", "during", "recurs", "upTo"])

const isStreamOperation = (
  context: Context,
  node: ESTree.Node,
  names: ReadonlySet<string>
): boolean =>
  isEffectMember(
    context,
    node.type === "CallExpression" ? node.callee : node,
    "Stream",
    names
  )

/** A schedule the rule cannot prove finite: nothing in it caps its recurrences or its duration. */
const isEndlessSchedule = (
  context: Context,
  schedule: ESTree.Node | undefined
): boolean =>
  schedule !== undefined &&
  findInSubtree(resolveConst(context, schedule), (node) =>
    isEffectMember(context, node, "Schedule", SCHEDULE_BOUNDS)
  ) === undefined

const isPipeCall = (context: Context, node: ESTree.CallExpression): boolean =>
  isPipeMethodCall(node) || isPipeFunction(context, node.callee)

/** The node that makes the stream after `stages` endless, or `undefined` when it ends or the rule cannot tell. */
const endlessAfter = (
  context: Context,
  [subject, ...stages]: ReadonlyArray<ESTree.Node>
): ESTree.Node | undefined => {
  let endless =
    subject === undefined ? undefined : endlessSource(context, subject)
  for (const stage of stages) {
    if (isStreamOperation(context, stage, TERMINATORS)) {
      endless = undefined
    } else if (isEffectMember(context, stage, "Stream", FOREVER)) {
      endless ??= stage
    } else if (
      stage.type === "CallExpression" &&
      isEffectMember(context, stage.callee, "Stream", REPEAT) &&
      isEndlessSchedule(context, stage.arguments[0])
    ) {
      endless ??= stage
    }
  }
  return endless
}

/** The node that makes `node`'s stream endless: an open source, a `forever`, or a repeat on an endless schedule. */
const endlessSource = (
  context: Context,
  node: ESTree.Node
): ESTree.Node | undefined => {
  const value = resolveConst(context, node)
  if (isEffectMember(context, value, "Stream", NEVER)) {
    return value
  }
  if (value.type !== "CallExpression") {
    return undefined
  }
  if (isPipeCall(context, value)) {
    return endlessAfter(context, pipeline(context, value))
  }
  const { callee, arguments: args } = value
  const [first, second] = args
  if (
    isEffectMember(context, callee, "Stream", ENDLESS_SOURCES) ||
    (isEffectMember(context, callee, "Stream", FOREVER) && first !== undefined)
  ) {
    return value
  }
  if (isEffectMember(context, callee, "Stream", FROM_SCHEDULE)) {
    return isEndlessSchedule(context, first) ? value : undefined
  }
  if (
    first !== undefined &&
    second !== undefined &&
    isEffectMember(context, callee, "Stream", REPEAT)
  ) {
    return isEndlessSchedule(context, second)
      ? value
      : endlessSource(context, first)
  }
  return first !== undefined &&
    isEffectMember(context, callee, "Stream", TRANSPARENT)
    ? endlessSource(context, first)
    : undefined
}

/** The endless node a collect consumes: `Stream.runCollect(stream)`, or a pipeline that reaches a collect. */
const collectedEndless = (
  context: Context,
  node: ESTree.CallExpression
): ESTree.Node | undefined => {
  if (isPipeCall(context, node)) {
    const stages = pipeline(context, node)
    const collect = stages.findIndex(
      (stage, index) =>
        index > 0 && isStreamOperation(context, stage, COLLECTORS)
    )
    return collect === -1
      ? undefined
      : endlessAfter(context, stages.slice(0, collect))
  }
  const [stream] = node.arguments
  return stream !== undefined &&
    isEffectMember(context, node.callee, "Stream", COLLECTORS)
    ? endlessSource(context, stream)
    : undefined
}

export const noRunCollectOnUnboundedStream: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow collecting a stream that never ends: `runCollect`, `runFold` and the other end-only consumers on an open source with no terminator.",
    },
    schema: [],
    messages: {
      unbounded:
        "This stream never ends, so a collect never returns. Bound it first (`Stream.take(n)`, `Stream.takeUntil`, `Stream.timeout`), or consume it with `Stream.runForEach`.",
    },
  },
  createOnce(context) {
    let reported = new Set<ESTree.Node>()
    return {
      before() {
        reported = new Set()
      },
      CallExpression(node) {
        const endless = collectedEndless(context, node)
        if (endless !== undefined && !reported.has(endless)) {
          reported.add(endless)
          context.report({ node: endless, messageId: "unbounded" })
        }
      },
    }
  },
})
