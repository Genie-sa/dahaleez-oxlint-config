import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  contains,
  isFunctionNode,
  unwrapExpression,
  walk,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { variableOf } from "../../../lib/scope.ts"

const ACQUIRERS = new Set(["acquireRelease", "acquireUseRelease"])
const SUCCEED = new Set(["succeed"])
const SYNC = new Set(["sync"])

/** Every value the thunk itself returns: its expression body, or the argument of each `return` outside nested functions. */
const returnedValues = (thunk: FunctionNode): ReadonlyArray<ESTree.Node> => {
  const { body } = thunk
  if (body === null) {
    return []
  }
  if (body.type !== "BlockStatement") {
    return [body]
  }
  const values: Array<ESTree.Node> = []
  walk(body, (node) => {
    if (node.type === "ReturnStatement" && node.argument !== null) {
      values.push(node.argument)
    }
    return !isFunctionNode(node)
  })
  return values
}

/** The value was bound outside the thunk, so it exists before acquire runs. An unresolved name is a global. */
const isCaptured = (
  context: Context,
  expression: ESTree.Node,
  thunk: FunctionNode,
  seen: Set<ESTree.Node>
): boolean => {
  const value = unwrapExpression(expression)
  if (value.type === "ThisExpression") {
    return true
  }
  if (value.type === "MemberExpression") {
    return (
      value.object.type !== "Super" &&
      isCaptured(context, value.object, thunk, seen)
    )
  }
  if (value.type !== "Identifier") {
    return false
  }
  const [definition] = variableOf(context, value)?.defs ?? []
  if (definition === undefined) {
    return true
  }
  const declared = definition.node
  if (seen.has(declared)) {
    return false
  }
  seen.add(declared)
  if (!contains(thunk, declared)) {
    return true
  }
  if (declared.type === "VariableDeclarator") {
    return (
      declared.init !== null && isCaptured(context, declared.init, thunk, seen)
    )
  }
  const defaulted = thunk.params.find(
    (parameter) =>
      parameter.type === "AssignmentPattern" &&
      parameter.left.type === "Identifier" &&
      parameter.left.name === value.name
  )
  return (
    defaulted?.type === "AssignmentPattern" &&
    isCaptured(context, defaulted.right, thunk, seen)
  )
}

const isEager = (context: Context, acquire: ESTree.Node): boolean => {
  if (acquire.type !== "CallExpression") {
    return false
  }
  if (isEffectMember(context, acquire.callee, "Effect", SUCCEED)) {
    return true
  }
  const [argument] = acquire.arguments
  const thunk = argument === undefined ? undefined : unwrapExpression(argument)
  return (
    isEffectMember(context, acquire.callee, "Effect", SYNC) &&
    isFunctionNode(thunk) &&
    returnedValues(thunk).some((value) =>
      isCaptured(context, value, thunk, new Set())
    )
  )
}

export const noEagerAcquire: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow an `Effect.acquireRelease` or `Effect.acquireUseRelease` acquire step that hands over a resource built before it runs.",
    },
    schema: [],
    messages: {
      eagerAcquire:
        "Construct the resource inside the acquire Effect: `Effect.sync(() => new Resource())` or `Effect.tryPromise(…)`. `Effect.succeed(handle)` or `Effect.sync(() => handle)` creates it before acquire runs, so an interruption in between leaks it.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const [first] = node.arguments
        if (
          first !== undefined &&
          isEffectMember(context, node.callee, "Effect", ACQUIRERS) &&
          isEager(context, unwrapExpression(first))
        ) {
          context.report({ node: first, messageId: "eagerAcquire" })
        }
      },
    }
  },
})
