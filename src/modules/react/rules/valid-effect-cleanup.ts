import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  isFunctionNode,
  keyName,
  memberName,
  propertyNamed,
  staticString,
  unwrapChain,
} from "../../../lib/ast.ts"
import { constValue, isGlobalNamed } from "../../../lib/scope.ts"
import { effectCalls, referenceKey } from "../internal/effect-cleanup.ts"
import { effectCall } from "../internal/react-imports.ts"

interface Listener {
  readonly target: string | undefined
  readonly event: string | undefined
  readonly handler: string | undefined
  readonly capture: boolean | undefined
}

const valueOf = (context: Context, node: ESTree.Node): ESTree.Node =>
  unwrapChain(constValue(context, unwrapChain(node)))

/** Only capture participates in listener identity. A spread can override an earlier value. */
const captureOf = (
  context: Context,
  options: ESTree.Node | undefined
): boolean | undefined => {
  if (options === undefined || isGlobalNamed(context, options, "undefined")) {
    return false
  }
  let value = options
  if (options.type === "ObjectExpression") {
    const property = options.properties.findLast((item) => {
      if (item.type === "SpreadElement") {
        return true
      }
      const name = keyName(item.key, item.computed)
      return name === "capture" || name === undefined
    })
    if (property === undefined) {
      return false
    }
    if (
      property.type !== "Property" ||
      keyName(property.key, property.computed) !== "capture"
    ) {
      return undefined
    }
    value = valueOf(context, property.value)
  }
  return value.type === "Literal" && typeof value.value === "boolean"
    ? value.value
    : undefined
}

const listener = (
  context: Context,
  call: ESTree.CallExpression,
  method: "addEventListener" | "removeEventListener"
): Listener | undefined => {
  const callee = unwrapChain(call.callee)
  let target: string | undefined = "window"
  if (callee.type === "MemberExpression" && memberName(callee) === method) {
    target = referenceKey(context, callee.object)
  } else if (!isGlobalNamed(context, callee, method)) {
    return undefined
  }
  const [type, callback, third] = call.arguments
  if (
    type === undefined ||
    callback === undefined ||
    call.arguments.some((argument) => argument.type === "SpreadElement")
  ) {
    return undefined
  }
  const options = third === undefined ? undefined : valueOf(context, third)
  // why: Aborting a signal can remove the listener without a removeEventListener call.
  if (
    method === "addEventListener" &&
    propertyNamed(options, "signal") !== undefined
  ) {
    return undefined
  }
  const handler = unwrapChain(callback)
  // why: The native rule already diagnoses a fresh function in removeEventListener.
  const inline = isFunctionNode(handler) && method === "addEventListener"
  return {
    target,
    event: staticString(valueOf(context, type)),
    handler: inline ? "<inline>" : referenceKey(context, handler),
    capture: captureOf(context, options),
  }
}

const compatible = <T>(left: T | undefined, right: T | undefined): boolean =>
  left === undefined || right === undefined || left === right

const matches = (added: Listener, removed: Listener): boolean =>
  compatible(added.target, removed.target) &&
  compatible(added.event, removed.event) &&
  compatible(added.handler, removed.handler) &&
  compatible(added.capture, removed.capture)

export const validEffectCleanup: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require an effect's cleanup to remove each event listener from the same target with the same event type, handler and capture flag.",
    },
    schema: [],
    messages: {
      mismatchedListener:
        "Remove this listener in the effect cleanup with the same target, event type, handler and capture flag. A mismatched removal leaves the listener active after unmount.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("addEventListener"),
      CallExpression(node) {
        const effect = effectCall(context, node)
        if (effect === undefined) {
          return
        }
        const { setup, cleanup } = effectCalls(context, effect.callback)
        if (cleanup === undefined) {
          return
        }
        const removed = cleanup.map((call) =>
          listener(context, call, "removeEventListener")
        )
        for (const call of setup) {
          const added = listener(context, call, "addEventListener")
          if (
            added !== undefined &&
            !removed.some((item) => item !== undefined && matches(added, item))
          ) {
            context.report({ node: call, messageId: "mismatchedListener" })
          }
        }
      },
    }
  },
})
