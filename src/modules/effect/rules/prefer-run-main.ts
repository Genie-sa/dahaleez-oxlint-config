import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  ancestors,
  isFunctionNode,
  staticMemberName,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { effectRef, isEffectMember } from "../../../lib/effect-imports.ts"
import { constValue } from "../../../lib/scope.ts"

const RUNNERS: ReadonlySet<string> = new Set([
  "runCallback",
  "runFork",
  "runPromise",
  "runPromiseExit",
  "runSync",
  "runSyncExit",
])
const RUNNERS_WITH: ReadonlySet<string> = new Set(
  [...RUNNERS].map((runner) => `${runner}With`)
)
const PROMISE_CHAIN_METHODS: ReadonlySet<string> = new Set([
  "catch",
  "finally",
  "then",
])
const MAKE = new Set(["make"])

/** Code that runs while the module loads: outside every function and class body. */
const isModuleTopLevel = (node: ESTree.Node): boolean => {
  for (const ancestor of ancestors(node)) {
    if (isFunctionNode(ancestor) || ancestor.type === "ClassBody") {
      return false
    }
  }
  return true
}

const isManagedRuntime = (context: Context, node: ESTree.Node): boolean => {
  const value = unwrapExpression(constValue(context, unwrapExpression(node)))
  return (
    value.type === "CallExpression" &&
    isEffectMember(context, value.callee, "ManagedRuntime", MAKE)
  )
}

/** `Effect.runPromise`, `Effect.runPromiseWith(services)` or `runtime.runPromise` on a `ManagedRuntime.make` const. */
const isRunner = (
  context: Context,
  input: ESTree.Node | undefined
): boolean => {
  if (input === undefined) {
    return false
  }
  const node = unwrapExpression(input)
  if (node.type === "CallExpression") {
    return isEffectMember(context, node.callee, "Effect", RUNNERS_WITH)
  }
  const ref = effectRef(context, node)
  if (ref !== undefined) {
    return ref.module === "Effect" && RUNNERS.has(ref.member)
  }
  return (
    node.type === "MemberExpression" &&
    RUNNERS.has(staticMemberName(node) ?? "") &&
    isManagedRuntime(context, node.object)
  )
}

/** The runner a statement launches, through `await`, `void`, `.then/.catch/.finally` and a trailing `pipe` step. */
const launchedRunner = (
  context: Context,
  input: ESTree.Node
): ESTree.Node | undefined => {
  let node = unwrapExpression(input)
  for (;;) {
    if (node.type === "AwaitExpression") {
      node = unwrapExpression(node.argument)
    } else if (node.type === "UnaryExpression" && node.operator === "void") {
      node = unwrapExpression(node.argument)
    } else if (
      node.type === "CallExpression" &&
      node.callee.type === "MemberExpression" &&
      PROMISE_CHAIN_METHODS.has(staticMemberName(node.callee) ?? "")
    ) {
      node = unwrapExpression(node.callee.object)
    } else {
      break
    }
  }
  if (node.type !== "CallExpression") {
    return undefined
  }
  const runner =
    staticMemberName(node.callee) === "pipe"
      ? node.arguments.at(-1)
      : node.callee
  return isRunner(context, runner) ? runner : undefined
}

export const preferRunMain: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require a platform `runMain` instead of an `Effect.run*` call that launches the program at module top level.",
    },
    schema: [],
    messages: {
      preferRunMain:
        "Launch the program with the platform's `runMain` (`NodeRuntime.runMain`, `BunRuntime.runMain`, `BrowserRuntime.runMain`) instead of a top-level `{{runner}}`: runMain interrupts fibers on SIGINT/SIGTERM, runs finalizers and sets the exit code.",
    },
  },
  createOnce(context) {
    return {
      ExpressionStatement(node) {
        if (!isModuleTopLevel(node)) {
          return
        }
        const runner = launchedRunner(context, node.expression)
        if (runner !== undefined) {
          context.report({
            node: node.expression,
            messageId: "preferRunMain",
            data: { runner: context.sourceCode.getText(runner) },
          })
        }
      },
    }
  },
})
