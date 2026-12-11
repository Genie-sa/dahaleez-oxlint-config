import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import { nearestFunction, staticMemberName } from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { variableOf } from "../../../lib/scope.ts"
import { isPipeFunction, isPipeMethodCall } from "../internal/layers-pipe.ts"
import { referencedEffectMember } from "../internal/references.ts"

const GEN = new Set(["gen"])
const LAYER_CONSTRUCTORS: ReadonlySet<string> = new Set([
  "effect",
  "effectContext",
  "effectDiscard",
  "unwrap",
])
const FIBER_OBSERVERS: ReadonlySet<string> = new Set([
  "await",
  "awaitAll",
  "join",
  "joinAll",
])

const isLayerConstructorCall = (
  context: Context,
  node: ESTree.Node
): boolean => {
  if (node.type !== "CallExpression") {
    return false
  }
  const callee =
    node.callee.type === "CallExpression" ? node.callee.callee : node.callee
  return isEffectMember(context, callee, "Layer", LAYER_CONSTRUCTORS)
}

/** The function is the layer constructor's own body: `Layer.effect(tag, Effect.gen(fn))`, piped or curried. */
const isLayerConstructorBody = (
  context: Context,
  fn: FunctionNode
): boolean => {
  const genCall = fn.parent
  let value: ESTree.Node =
    genCall.type === "CallExpression" &&
    isEffectMember(context, genCall.callee, "Effect", GEN)
      ? genCall
      : fn
  for (;;) {
    const parent: ESTree.Node = value.parent
    if (parent.type !== "MemberExpression" || parent.object !== value) {
      return (
        parent.type === "CallExpression" &&
        parent.arguments.some((argument) => argument === value) &&
        isLayerConstructorCall(context, parent)
      )
    }
    const pipeCall: ESTree.Node = parent.parent
    if (
      pipeCall.type !== "CallExpression" ||
      pipeCall.callee !== parent ||
      staticMemberName(parent) !== "pipe"
    ) {
      return false
    }
    value = pipeCall
  }
}

const isPipeCall = (
  context: Context,
  node: ESTree.Node
): node is ESTree.CallExpression =>
  isPipeMethodCall(node) ||
  (node.type === "CallExpression" && isPipeFunction(context, node.callee))

/** The expression that evaluates to the fiber a fork reference starts: `yield* Effect.forkChild(x)`, `yield* x.pipe(Effect.forkChild)`. */
const forkResult = (context: Context, fork: ESTree.Node): ESTree.Node => {
  let result = fork
  while (
    result.parent?.type === "CallExpression" &&
    result.parent.callee === result
  ) {
    result = result.parent
  }
  const stage = result.parent
  if (
    stage !== null &&
    isPipeCall(context, stage) &&
    stage.arguments.at(-1) === result
  ) {
    result = stage
  }
  const yielded = result.parent
  return yielded?.type === "YieldExpression" && yielded.delegate
    ? yielded
    : result
}

const fiberVariable = (
  context: Context,
  fork: ESTree.Node
): Variable | undefined => {
  const result = forkResult(context, fork)
  const declarator = result.parent
  return declarator?.type === "VariableDeclarator" &&
    declarator.init === result &&
    declarator.id.type === "Identifier"
    ? variableOf(context, declarator.id)
    : undefined
}

const isFiberObserver = (context: Context, node: ESTree.Node): boolean =>
  isEffectMember(
    context,
    node.type === "CallExpression" ? node.callee : node,
    "Fiber",
    FIBER_OBSERVERS
  )

const pipesIntoObserver = (
  context: Context,
  pipe: ESTree.CallExpression
): boolean => pipe.arguments.some((stage) => isFiberObserver(context, stage))

/** The read hands the fiber to `Fiber.join`, `Fiber.await` or their `All` forms, directly or through a pipe. */
const observes = (context: Context, read: ESTree.Node): boolean => {
  const { parent } = read
  const argument = parent?.type === "ArrayExpression" ? parent : read
  const call = argument.parent
  if (
    call?.type === "CallExpression" &&
    call.arguments.some((candidate) => candidate === argument) &&
    isFiberObserver(context, call.callee)
  ) {
    return true
  }
  if (parent?.type === "MemberExpression" && parent.object === read) {
    const pipe = parent.parent
    return (
      isPipeMethodCall(pipe) &&
      pipe.callee === parent &&
      pipesIntoObserver(context, pipe)
    )
  }
  return (
    parent?.type === "CallExpression" &&
    parent.arguments[0] === read &&
    isPipeFunction(context, parent.callee) &&
    pipesIntoObserver(context, parent)
  )
}

const isObservedFork = (context: Context, fork: ESTree.Node): boolean =>
  fiberVariable(context, fork)?.references.some(
    (reference) => reference.isRead() && observes(context, reference.identifier)
  ) === true

export const noForkDetach: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `Effect.forkDetach`, and an unobserved `Effect.forkChild` in a Layer constructor; fork into the owner's scope instead.",
    },
    hasSuggestions: true,
    schema: [],
    messages: {
      detach:
        "Give this fiber an owner with `Effect.forkScoped` or `Effect.forkIn`: a detached fiber outlives tests, runtime disposal and hot reloads, and its failures are never observed. For a process-lifetime fiber, disable this line with a reason that names its owner.",
      layerChild:
        "Fork with `Effect.forkScoped` inside a Layer constructor, or join the fiber before the layer is built: `forkChild` ties the fiber to whichever fiber builds the layer, so layer teardown never stops it.",
      useForkScoped: "Replace with `Effect.forkScoped`.",
    },
  },
  createOnce(context) {
    const report = (node: ESTree.Node) => {
      const ref = referencedEffectMember(context, node)
      if (ref?.module !== "Effect") {
        return
      }
      if (ref.member === "forkDetach") {
        context.report({ node, messageId: "detach" })
        return
      }
      const owner = nearestFunction(node)
      if (
        ref.member !== "forkChild" ||
        owner === undefined ||
        !isLayerConstructorBody(context, owner) ||
        isObservedFork(context, node)
      ) {
        return
      }
      context.report({
        node,
        messageId: "layerChild",
        suggest:
          node.type === "MemberExpression" && !node.computed
            ? [
                {
                  messageId: "useForkScoped",
                  fix: (fixer) =>
                    fixer.replaceText(node.property, "forkScoped"),
                },
              ]
            : [],
      })
    }
    return { Identifier: report, MemberExpression: report }
  },
})
