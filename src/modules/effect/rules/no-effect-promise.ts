import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  findInSubtree,
  isFunctionNode,
  returnedExpression,
  staticMemberName,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"
import { descendants } from "../internal/references.ts"

const PROMISE: ReadonlySet<string> = new Set(["promise"])
const SCHEDULER_WAITS: ReadonlySet<string> = new Set(["yield", "wait"])
const BODY_READERS: ReadonlySet<string> = new Set([
  "arrayBuffer",
  "blob",
  "bytes",
  "formData",
  "json",
  "text",
])

const methodCallOn = (
  context: Context,
  node: ESTree.CallExpression,
  global: string,
  methods: ReadonlySet<string>
): boolean =>
  node.callee.type === "MemberExpression" &&
  methods.has(staticMemberName(node.callee) ?? "") &&
  isGlobalNamed(context, node.callee.object, global)

/** `fetch`, a dynamic `import()`, a body reader, or any method of a local object can reject. */
const containsRejectableCall = (
  context: Context,
  fn: FunctionNode
): boolean => {
  for (const node of descendants(fn)) {
    if (node.type === "ImportExpression") {
      return true
    }
    if (node.type !== "CallExpression") {
      continue
    }
    const { callee } = node
    const method = staticMemberName(callee)
    if (
      isGlobalNamed(context, callee, "fetch") ||
      (method !== undefined && BODY_READERS.has(method)) ||
      (callee.type === "MemberExpression" &&
        method !== undefined &&
        callee.object.type === "Identifier" &&
        !isGlobalNamed(context, callee.object, "Promise") &&
        !isGlobalNamed(context, callee.object, "scheduler"))
    ) {
      return true
    }
  }
  return false
}

const RESOLVE: ReadonlySet<string> = new Set(["resolve"])

// why: `Promise.resolve(p)` adopts `p`, so it rejects when its argument computes a promise that rejects.
const computesValue = (node: ESTree.Node): boolean =>
  findInSubtree(
    node,
    (inner) =>
      inner.type === "CallExpression" ||
      inner.type === "NewExpression" ||
      inner.type === "AwaitExpression" ||
      inner.type === "ImportExpression"
  ) !== undefined

/** The thunk only resolves: `Promise.resolve(value)`, `scheduler.yield()`, or a `new Promise` that never rejects. */
const isTotalThunk = (context: Context, fn: FunctionNode): boolean => {
  const result = returnedExpression(fn)
  if (result?.type === "CallExpression") {
    if (methodCallOn(context, result, "scheduler", SCHEDULER_WAITS)) {
      return true
    }
    return (
      methodCallOn(context, result, "Promise", RESOLVE) &&
      !result.arguments.some((argument) => computesValue(argument))
    )
  }
  if (
    result?.type !== "NewExpression" ||
    !isGlobalNamed(context, result.callee, "Promise")
  ) {
    return false
  }
  const [executor] = result.arguments
  return (
    isFunctionNode(executor) &&
    executor.params.length <= 1 &&
    !containsRejectableCall(context, executor)
  )
}

export const noEffectPromise: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `Effect.promise` unless its thunk provably cannot reject.",
    },
    schema: [],
    messages: {
      noEffectPromise:
        "Use `Effect.tryPromise({ try: (signal) => …, catch: (cause) => new XError({ cause }) })`: `Effect.promise` turns every rejection into a defect that `catchTag`, retries and error metrics never see.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (!isEffectMember(context, node.callee, "Effect", PROMISE)) {
          return
        }
        const [thunk] = node.arguments
        if (!isFunctionNode(thunk) || !isTotalThunk(context, thunk)) {
          context.report({ node, messageId: "noEffectPromise" })
        }
      },
    }
  },
})
