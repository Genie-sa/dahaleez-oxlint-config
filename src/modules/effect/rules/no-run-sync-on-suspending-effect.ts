import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  findInSubtree,
  staticMemberName,
  unwrapChain,
} from "../../../lib/ast.ts"
import { effectRef, isEffectMember } from "../../../lib/effect-imports.ts"
import { resolveConst } from "../internal/bindings.ts"
import { effectGenerator } from "../internal/effect-fn.ts"
import { isPositiveDuration } from "../internal/runtime-duration.ts"

const SYNC_RUNNERS: ReadonlySet<string> = new Set(["runSync", "runSyncExit"])
const SYNC_RUNNERS_WITH: ReadonlySet<string> = new Set([
  "runSyncWith",
  "runSyncExitWith",
])
const SUSPENDING_CONSTRUCTORS = new Set(["promise", "tryPromise"])
const SLEEP = new Set(["sleep"])
const NEVER = new Set(["never"])
const MAKE = new Set(["make"])

const isManagedRuntime = (context: Context, node: ESTree.Node): boolean => {
  const value = resolveConst(context, node)
  return (
    value.type === "CallExpression" &&
    isEffectMember(context, value.callee, "ManagedRuntime", MAKE)
  )
}

/** The sync runner `callee` names: `Effect.runSync`, `Effect.runSyncWith(services)` or `runtime.runSync` on a `ManagedRuntime.make` const. */
const syncRunner = (
  context: Context,
  callee: ESTree.Node
): string | undefined => {
  if (callee.type === "CallExpression") {
    const ref = effectRef(context, callee.callee)
    return ref?.module === "Effect" && SYNC_RUNNERS_WITH.has(ref.member)
      ? `Effect.${ref.member}`
      : undefined
  }
  const ref = effectRef(context, callee)
  if (ref !== undefined) {
    return ref.module === "Effect" && SYNC_RUNNERS.has(ref.member)
      ? `Effect.${ref.member}`
      : undefined
  }
  const method = staticMemberName(callee)
  return callee.type === "MemberExpression" &&
    method !== undefined &&
    SYNC_RUNNERS.has(method) &&
    isManagedRuntime(context, callee.object)
    ? `runtime.${method}`
    : undefined
}

const isKnownSuspendingEffect = (
  context: Context,
  input: ESTree.Node,
  seen: ReadonlySet<ESTree.Node>
): boolean => {
  if (seen.has(input)) {
    return false
  }
  const visited = new Set([...seen, input])
  const effect = unwrapChain(resolveConst(context, input))
  if (effect.type !== "CallExpression") {
    return isEffectMember(context, effect, "Effect", NEVER)
  }
  const [first] = effect.arguments
  if (isEffectMember(context, effect.callee, "Effect", SLEEP)) {
    return first !== undefined && isPositiveDuration(context, first)
  }
  if (
    isEffectMember(context, effect.callee, "Effect", SUSPENDING_CONSTRUCTORS)
  ) {
    return true
  }
  if (
    effect.callee.type === "MemberExpression" &&
    staticMemberName(effect.callee) === "pipe"
  ) {
    return isKnownSuspendingEffect(context, effect.callee.object, visited)
  }
  const generator = effectGenerator(context, effect)
  const body = generator?.body
  return (
    body !== null &&
    body !== undefined &&
    findInSubtree(
      body,
      (node) =>
        node.type === "YieldExpression" &&
        node.delegate &&
        node.argument !== null &&
        isKnownSuspendingEffect(context, node.argument, visited),
      { enterFunctions: false }
    ) !== undefined
  )
}

export const noRunSyncOnSuspendingEffect: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow running an Effect that is known to suspend with `Effect.runSync` or `Effect.runSyncExit`.",
    },
    schema: [],
    messages: {
      syncRunOnSuspending:
        "`{{runner}}` cannot complete an Effect that suspends. Run it with `Effect.runPromise` or `Effect.runFork`, in the composition root or the Promise bridge.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const runner = syncRunner(context, node.callee)
        const [argument] = node.arguments
        if (
          runner !== undefined &&
          argument !== undefined &&
          argument.type !== "SpreadElement" &&
          isKnownSuspendingEffect(context, argument, new Set())
        ) {
          context.report({
            node,
            messageId: "syncRunOnSuspending",
            data: { runner },
          })
        }
      },
    }
  },
})
