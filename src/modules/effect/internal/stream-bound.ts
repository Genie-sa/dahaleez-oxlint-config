import type { Context, ESTree } from "@oxlint/plugins"

import { stepRef, steps } from "./layers-pipe.ts"

/** Stream consumers that run until the stream ends. `runHead` and `runForEachWhile` stop early, so they are left out. */
const STREAM_RUNS: ReadonlySet<string> = new Set([
  "run",
  "runCollect",
  "runCount",
  "runDrain",
  "runFold",
  "runFoldEffect",
  "runForEach",
  "runForEachArray",
  "runIntoPubSub",
  "runIntoQueue",
  "runLast",
  "runSum",
])
/** Consumers that exist for their side effects: on a stream of unknown length, they are the long-running worker shape. */
const STREAM_CONSUMERS: ReadonlySet<string> = new Set([
  "runDrain",
  "runForEach",
  "runForEachArray",
  "runIntoPubSub",
  "runIntoQueue",
])
const FINITE_STREAMS: ReadonlySet<string> = new Set([
  "empty",
  "fail",
  "fromArray",
  "fromArrayEffect",
  "fromArrays",
  "fromEffect",
  "fromEffectDrain",
  "fromIterable",
  "fromIterableEffect",
  "make",
  "range",
  "succeed",
])
const UNBOUNDED_STREAMS: ReadonlySet<string> = new Set([
  "fromEffectRepeat",
  "fromEffectSchedule",
  "fromEventListener",
  "fromIterableEffectRepeat",
  "fromPubSub",
  "fromPubSubTake",
  "fromQueue",
  "fromSchedule",
  "fromSubscription",
  "iterate",
  "never",
  "tick",
])
const UNBOUNDED_STREAM_STEPS: ReadonlySet<string> = new Set([
  "forever",
  "repeat",
])
const STREAM_TERMINATORS: ReadonlySet<string> = new Set([
  "haltWhen",
  "interruptWhen",
  "take",
  "takeRight",
  "takeUntil",
  "takeUntilEffect",
  "takeWhile",
  "takeWhileEffect",
  "takeWhileFilter",
  "timeout",
  "timeoutOrElse",
])

type Bound = "finite" | "unbounded" | "unknown"

const streamMember = (
  context: Context,
  step: ESTree.Node
): string | undefined => {
  const ref = stepRef(context, step)
  return ref?.module === "Stream" ? ref.member : undefined
}

const boundAfter = (
  context: Context,
  bound: Bound,
  step: ESTree.Node
): Bound => {
  const member = streamMember(context, step)
  if (member === undefined) {
    return bound
  }
  if (STREAM_TERMINATORS.has(member)) {
    return "finite"
  }
  return UNBOUNDED_STREAM_STEPS.has(member) ? "unbounded" : bound
}

const sourceBound = (context: Context, source: ESTree.Node): Bound => {
  const member = streamMember(context, source)
  if (member === undefined) {
    return "unknown"
  }
  if (FINITE_STREAMS.has(member)) {
    return "finite"
  }
  if (UNBOUNDED_STREAMS.has(member)) {
    return "unbounded"
  }
  const [self] = source.type === "CallExpression" ? source.arguments : []
  return self === undefined
    ? "unknown"
    : boundAfter(context, streamBound(context, steps(context, self)), source)
}

const streamBound = (
  context: Context,
  streamSteps: ReadonlyArray<ESTree.Node>
): Bound => {
  const [source, ...rest] = streamSteps
  return source === undefined
    ? "unknown"
    : rest.reduce(
        (bound, step) => boundAfter(context, bound, step),
        sourceBound(context, source)
      )
}

/** The stream a run consumes: the data-first argument at the head of a pipeline, else the steps before it. */
export const consumedStream = (
  context: Context,
  run: ESTree.Node,
  before: ReadonlyArray<ESTree.Node>
): ReadonlyArray<ESTree.Node> => {
  const [self] = run.type === "CallExpression" ? run.arguments : []
  if (before.length > 0 || self === undefined) {
    return before
  }
  return steps(context, self)
}

export const isRunToEnd = (
  context: Context,
  member: string,
  stream: ReadonlyArray<ESTree.Node>
): boolean => {
  if (!STREAM_RUNS.has(member)) {
    return false
  }
  const bound = streamBound(context, stream)
  return bound === "unknown"
    ? STREAM_CONSUMERS.has(member)
    : bound === "unbounded"
}
