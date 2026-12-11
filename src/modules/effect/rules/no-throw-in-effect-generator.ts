import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { contains, nearestFunction } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { resolveConst } from "../internal/bindings.ts"

const GENERATOR_FACTORIES: ReadonlySet<string> = new Set([
  "fn",
  "fnUntraced",
  "fnUntracedEager",
  "gen",
])
const NAMED_FN: ReadonlySet<string> = new Set(["fn"])

/** The first argument that is, or is a `const` bound to, a generator function: `Effect.gen(this, function* …)`. */
const generatorArgument = (
  context: Context,
  args: ReadonlyArray<ESTree.Argument>
): ESTree.Function | undefined => {
  for (const argument of args) {
    if (argument.type === "SpreadElement") {
      continue
    }
    const value = resolveConst(context, argument)
    if (value.type === "FunctionExpression" && value.generator) {
      return value
    }
  }
  return undefined
}

const caughtBeforeBoundary = (
  node: ESTree.ThrowStatement,
  boundary: ESTree.Node
): boolean => {
  for (
    let current: ESTree.Node | null = node.parent;
    current !== null && current !== boundary;
    current = current.parent
  ) {
    if (
      current.type === "TryStatement" &&
      current.handler !== null &&
      contains(current.block, node)
    ) {
      return true
    }
  }
  return false
}

export const noThrowInEffectGenerator: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow a `throw` that escapes the generator of `Effect.gen` or `Effect.fn`.",
    },
    schema: [],
    messages: {
      throwInGenerator:
        "Fail with a typed error instead: `return yield* new XError(...)`, or `return yield* Effect.die(...)` for a broken invariant. A `throw` that escapes an Effect generator becomes an untyped defect.",
    },
  },
  createOnce(context) {
    let effectGenerators = new WeakSet<ESTree.Node>()
    const pendingThrows: Array<ESTree.ThrowStatement> = []
    return {
      before() {
        effectGenerators = new WeakSet()
        pendingThrows.length = 0
      },
      CallExpression(node) {
        const { callee } = node
        const isGeneratorFactory =
          isEffectMember(context, callee, "Effect", GENERATOR_FACTORIES) ||
          (callee.type === "CallExpression" &&
            isEffectMember(context, callee.callee, "Effect", NAMED_FN))
        const generator = isGeneratorFactory
          ? generatorArgument(context, node.arguments)
          : undefined
        if (generator !== undefined) {
          effectGenerators.add(generator)
        }
      },
      ThrowStatement(node) {
        pendingThrows.push(node)
      },
      "Program:exit"() {
        for (const node of pendingThrows) {
          const owner = nearestFunction(node)
          if (
            owner !== undefined &&
            effectGenerators.has(owner) &&
            !caughtBeforeBoundary(node, owner)
          ) {
            context.report({ node, messageId: "throwInGenerator" })
          }
        }
      },
    }
  },
})
