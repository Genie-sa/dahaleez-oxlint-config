import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { nearestFunction, staticMemberName } from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"
import { importsEffect, insidePromiseBridge } from "../internal/globals.ts"

/**
 * Applies only in files that import Effect. The thunk handed to
 * `Effect.promise` or `Effect.tryPromise` is the bridge itself and is left
 * alone; the entry turns the rule off in Promise zones.
 */
export const noPromiseInEffectCode: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow `async` functions, top-level `await`, `new Promise` and `.then` in files that use Effect.",
    },
    schema: [],
    messages: {
      asyncFunction:
        "Write this as `Effect.gen` or `Effect.fn` instead of an `async` function, and wrap each Promise it awaits with `Effect.tryPromise`.",
      topLevelAwait:
        "Compose the module's work as an Effect instead of awaiting at the top level; the composition root runs it.",
      newPromise:
        "Build the value with `Effect.callback` (or `Effect.tryPromise` around a Promise API) instead of `new Promise`.",
      promiseThen:
        "Chain with `Effect.map`/`Effect.flatMap` inside `Effect.gen`, and wrap the Promise with `Effect.tryPromise`, instead of `.then`.",
    },
  },
  createOnce(context) {
    let effectFile = false
    const applies = (node: ESTree.Node): boolean =>
      effectFile && !insidePromiseBridge(context, node)
    const checkFunction = (node: FunctionNode): void => {
      if (node.async && applies(node)) {
        context.report({ node, messageId: "asyncFunction" })
      }
    }
    return {
      before: () => {
        effectFile = false
        return context.sourceCode.text.includes("effect")
      },
      Program: () => {
        effectFile = importsEffect(context)
      },
      FunctionDeclaration: checkFunction,
      FunctionExpression: checkFunction,
      ArrowFunctionExpression: checkFunction,
      AwaitExpression: (node) => {
        if (nearestFunction(node) === undefined && applies(node)) {
          context.report({ node, messageId: "topLevelAwait" })
        }
      },
      ForOfStatement: (node) => {
        if (
          node.await &&
          nearestFunction(node) === undefined &&
          applies(node)
        ) {
          context.report({ node, messageId: "topLevelAwait" })
        }
      },
      NewExpression: (node) => {
        if (isGlobalNamed(context, node.callee, "Promise") && applies(node)) {
          context.report({ node, messageId: "newPromise" })
        }
      },
      CallExpression: (node) => {
        if (staticMemberName(node.callee) === "then" && applies(node)) {
          context.report({ node: node.callee, messageId: "promiseThen" })
        }
      },
    }
  },
})
