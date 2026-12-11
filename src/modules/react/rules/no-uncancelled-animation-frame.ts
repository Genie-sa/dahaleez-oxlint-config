import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { memberName, unwrapChain } from "../../../lib/ast.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"
import {
  effectCalls,
  isWindowObject,
  referenceKey,
} from "../internal/effect-cleanup.ts"
import { effectCall } from "../internal/react-imports.ts"

const isFrameCall = (
  context: Context,
  call: ESTree.CallExpression,
  name: "requestAnimationFrame" | "cancelAnimationFrame"
): boolean => {
  const callee = unwrapChain(call.callee)
  return (
    isGlobalNamed(context, callee, name) ||
    (callee.type === "MemberExpression" &&
      memberName(callee) === name &&
      isWindowObject(context, callee.object))
  )
}

/** The location holding the latest request id, including assignments to a ref's `current`. */
const frameHandle = (
  context: Context,
  request: ESTree.CallExpression
): string | undefined => {
  let parent: ESTree.Node | null = request.parent
  while (parent !== null && unwrapChain(parent) === request) {
    parent = parent.parent
  }
  if (parent?.type === "VariableDeclarator") {
    return referenceKey(context, parent.id)
  }
  return parent?.type === "AssignmentExpression" && parent.operator === "="
    ? referenceKey(context, parent.left)
    : undefined
}

const cancelledHandles = (
  context: Context,
  cleanup: ReadonlyArray<ESTree.CallExpression>
): ReadonlySet<string> => {
  const cancelled = new Set<string>()
  for (const call of cleanup) {
    const [argument] = call.arguments
    if (
      argument !== undefined &&
      isFrameCall(context, call, "cancelAnimationFrame")
    ) {
      const handle = referenceKey(context, argument)
      if (handle !== undefined) {
        cancelled.add(handle)
      }
    }
  }
  return cancelled
}

export const noUncancelledAnimationFrame: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require an effect that schedules an animation frame to cancel the pending frame in its cleanup, including frames scheduled by a recurring loop.",
    },
    schema: [],
    messages: {
      uncancelledFrame:
        "Save the id returned by `requestAnimationFrame` and call `cancelAnimationFrame(id)` in the effect cleanup. For a loop, update the saved id on every frame so cleanup cancels the latest request.",
    },
  },
  createOnce(context) {
    const isRequest = (call: ESTree.CallExpression): boolean =>
      isFrameCall(context, call, "requestAnimationFrame")
    return {
      before: () => context.sourceCode.text.includes("requestAnimationFrame"),
      CallExpression(node) {
        const effect = effectCall(context, node)
        if (effect === undefined) {
          return
        }
        const { setup, cleanup } = effectCalls(
          context,
          effect.callback,
          isRequest
        )
        const cancelled = cancelledHandles(context, cleanup ?? [])
        const reported = new Set<string>()
        for (const call of setup) {
          if (!isRequest(call)) {
            continue
          }
          const handle = frameHandle(context, call)
          if (handle !== undefined && cancelled.has(handle)) {
            continue
          }
          // why: A loop often schedules both its first and subsequent frames from the same effect.
          const [callback] = call.arguments
          const key =
            handle ??
            (callback === undefined
              ? undefined
              : referenceKey(context, callback))
          if (key !== undefined) {
            if (reported.has(key)) {
              continue
            }
            reported.add(key)
          }
          context.report({ node: call, messageId: "uncancelledFrame" })
        }
      },
    }
  },
})
