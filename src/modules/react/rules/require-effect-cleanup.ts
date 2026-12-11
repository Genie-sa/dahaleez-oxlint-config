import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { calleeName, findInSubtree } from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"
import { effectCall } from "../internal/react-imports.ts"

/** Calls that register something an effect has to undo. A one-shot `setTimeout` is left alone. */
const REGISTERING_CALLS: ReadonlySet<string> = new Set([
  "addEventListener",
  "addListener",
  "subscribe",
  "setInterval",
])

/** Calls whose result is never the cleanup: an interval id, or nothing, or a subscription object. */
const NON_CLEANUP_CALLS: ReadonlySet<string> = new Set([
  "addEventListener",
  "addListener",
  "setInterval",
])

/** Globals whose instance an effect has to close, abort or disconnect. */
const REGISTERING_CONSTRUCTORS: ReadonlyArray<string> = [
  "WebSocket",
  "EventSource",
  "AbortController",
  "ResizeObserver",
  "MutationObserver",
  "IntersectionObserver",
]

const constructedGlobal = (
  context: Context,
  node: ESTree.Node
): string | undefined =>
  node.type === "NewExpression"
    ? REGISTERING_CONSTRUCTORS.find((name) =>
        isGlobalNamed(context, node.callee, name)
      )
    : undefined

const registeredName = (
  context: Context,
  node: ESTree.Node
): string | undefined => {
  const constructed = constructedGlobal(context, node)
  if (constructed !== undefined) {
    return `new ${constructed}`
  }
  const name = node.type === "CallExpression" ? calleeName(node) : undefined
  return name !== undefined && REGISTERING_CALLS.has(name) ? name : undefined
}

/** Whether a returned value can be the cleanup: `store.subscribe(fn)` returns its own unsubscribe. */
const canBeCleanup = (context: Context, value: ESTree.Node): boolean => {
  if (constructedGlobal(context, value) !== undefined) {
    return false
  }
  const name = value.type === "CallExpression" ? calleeName(value) : undefined
  return name === undefined || !NON_CLEANUP_CALLS.has(name)
}

const returnsCleanup = (context: Context, effect: FunctionNode): boolean => {
  const { body } = effect
  if (body === null) {
    return false
  }
  if (body.type !== "BlockStatement") {
    return canBeCleanup(context, body)
  }
  return (
    findInSubtree(
      body,
      (node) =>
        node.type === "ReturnStatement" &&
        node.argument !== null &&
        canBeCleanup(context, node.argument),
      { enterFunctions: false }
    ) !== undefined
  )
}

export const requireEffectCleanup: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require an effect that adds a listener, subscribes, starts an interval, or opens a `WebSocket`, `EventSource`, `AbortController` or observer to return a cleanup. Without one, every re-run and unmount leaves the previous one running.",
    },
    schema: [],
    messages: {
      missingCleanup:
        "Return a cleanup from this effect that undoes `{{registered}}`: remove the listener, unsubscribe, `clearInterval`, `close()`, `abort()` or `disconnect()`. Without one, every re-run and unmount leaves the previous one running.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("Effect"),
      CallExpression(node) {
        const effect = effectCall(context, node)
        const body = effect?.callback.body
        if (effect === undefined || body === null || body === undefined) {
          return
        }
        const registered = findInSubtree(
          body,
          (candidate) => registeredName(context, candidate) !== undefined
        )
        if (
          registered === undefined ||
          returnsCleanup(context, effect.callback)
        ) {
          return
        }
        context.report({
          node: registered,
          messageId: "missingCleanup",
          data: { registered: registeredName(context, registered) ?? "" },
        })
      },
    }
  },
})
