import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { isFunctionNode, returnedExpression } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { referencedEffectMember } from "../internal/references.ts"

const DIE = new Set(["die"])

const isDie = (context: Context, node: ESTree.Node | undefined): boolean =>
  node !== undefined && isEffectMember(context, node, "Effect", DIE)

/** `Effect.catch(Effect.die)`, or a handler whose whole result is `Effect.die(…)`. */
const isDieOnlyHandler = (
  context: Context,
  handler: ESTree.Node | undefined
): boolean => {
  if (isDie(context, handler)) {
    return true
  }
  if (!isFunctionNode(handler)) {
    return false
  }
  const returned = returnedExpression(handler)
  return returned?.type === "CallExpression" && isDie(context, returned.callee)
}

const isErasure = (context: Context, node: ESTree.Node): boolean => {
  const ref = referencedEffectMember(context, node)
  if (ref?.module === "Layer") {
    return ref.member === "orDie"
  }
  if (ref?.module !== "Effect") {
    return false
  }
  if (ref.member === "orDie") {
    return true
  }
  const call = node.parent
  return (
    ref.member === "catch" &&
    call?.type === "CallExpression" &&
    call.callee === node &&
    isDieOnlyHandler(context, call.arguments.at(-1))
  )
}

export const noEffectOrDie: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `Effect.orDie`, `Layer.orDie` and catch handlers that only die, which turn typed failures into defects.",
    },
    schema: [],
    messages: {
      noEffectOrDie:
        "Keep expected failures typed in `E`: `Effect.orDie`, `Layer.orDie` and a catch handler that only dies turn them into defects. Die only for a broken invariant.",
    },
  },
  createOnce(context) {
    const report = (node: ESTree.Node) => {
      if (isErasure(context, node)) {
        context.report({ node, messageId: "noEffectOrDie" })
      }
    }
    return {
      Identifier: report,
      MemberExpression: report,
    }
  },
})
