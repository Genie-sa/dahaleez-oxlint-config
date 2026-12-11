import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { memberName } from "../../../lib/ast.ts"
import { importsEffect, isGlobalReference } from "../internal/globals.ts"

type MessageId =
  | "fetch"
  | "timer"
  | "microtask"
  | "clock"
  | "random"
  | "env"
  | "console"

const GLOBAL_FUNCTIONS: ReadonlyMap<string, MessageId> = new Map<
  string,
  MessageId
>([
  ["fetch", "fetch"],
  ["setTimeout", "timer"],
  ["setInterval", "timer"],
  ["setImmediate", "microtask"],
  ["queueMicrotask", "microtask"],
])

const GLOBAL_MEMBERS: ReadonlyMap<
  string,
  ReadonlyMap<string, MessageId>
> = new Map([
  ["Date", new Map<string, MessageId>([["now", "clock"]])],
  ["performance", new Map<string, MessageId>([["now", "clock"]])],
  ["Math", new Map<string, MessageId>([["random", "random"]])],
  [
    "crypto",
    new Map<string, MessageId>([
      ["randomUUID", "random"],
      ["getRandomValues", "random"],
    ]),
  ],
  ["process", new Map<string, MessageId>([["env", "env"]])],
])

/**
 * Applies only in files that import Effect, where the Effect service is a
 * fix; the entry turns the rule off in Promise zones.
 */
export const noRawGlobals: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow the platform globals Effect code reads through services: `fetch`, timers, the clock, randomness, `process.env` and `console`.",
    },
    schema: [],
    messages: {
      fetch:
        'Send requests through `HttpClient` from "effect/http" instead of `fetch`, so they are traced, interruptible and replaceable in tests.',
      timer:
        "Wait with `Effect.sleep`, or repeat with a `Schedule`, instead of `{{name}}`.",
      microtask:
        "Yield to other fibers with `Effect.yieldNow` instead of `{{name}}`.",
      clock:
        "Read time from `Clock.currentTimeMillis` or `DateTime.now` instead of `{{name}}`, so tests control it with `TestClock`.",
      random:
        "Draw randomness from `Random` instead of `{{name}}`, so tests can seed it.",
      env: "Read settings through `Config` instead of `process.env`; the composition root installs the `ConfigProvider`.",
      console:
        "Log with `Effect.log`, `Effect.logInfo` or `Effect.logError` instead of `{{name}}`, so logs carry the fiber's spans and annotations.",
    },
  },
  createOnce(context) {
    let effectFile = false
    const report = (node: ESTree.Node, messageId: MessageId, name: string) => {
      context.report({ node, messageId, data: { name } })
    }
    return {
      before: () => {
        effectFile = false
        return context.sourceCode.text.includes("effect")
      },
      Program: () => {
        effectFile = importsEffect(context)
      },
      Identifier: (node) => {
        const messageId = effectFile
          ? GLOBAL_FUNCTIONS.get(node.name)
          : undefined
        if (messageId !== undefined && isGlobalReference(context, node)) {
          report(node, messageId, node.name)
        }
      },
      MemberExpression: (node) => {
        const { object } = node
        if (!effectFile || object.type !== "Identifier") {
          return
        }
        const property = memberName(node)
        const messageId =
          object.name === "console"
            ? "console"
            : GLOBAL_MEMBERS.get(object.name)?.get(property ?? "")
        if (
          messageId !== undefined &&
          property !== undefined &&
          isGlobalReference(context, object)
        ) {
          report(node, messageId, `${object.name}.${property}`)
        }
      },
      NewExpression: (node) => {
        if (
          effectFile &&
          node.callee.type === "Identifier" &&
          node.callee.name === "Date" &&
          node.arguments.length === 0 &&
          isGlobalReference(context, node.callee)
        ) {
          report(node, "clock", "new Date()")
        }
      },
      CallExpression: (node) => {
        if (
          effectFile &&
          node.callee.type === "Identifier" &&
          node.callee.name === "Date" &&
          isGlobalReference(context, node.callee)
        ) {
          report(node, "clock", "Date()")
        }
      },
    }
  },
})
