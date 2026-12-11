import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { isFunctionNode } from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"

const CACHED: ReadonlySet<string> = new Set([
  "cached",
  "cachedInvalidateWithTTL",
  "cachedWithTTL",
])
const CACHE_CONSTRUCTORS: ReadonlySet<string> = new Set(["make", "makeWith"])
const CACHE_MODULES: ReadonlyArray<string> = ["Cache", "ScopedCache", "RcMap"]
const GEN: ReadonlySet<string> = new Set(["gen"])
const FN: ReadonlySet<string> = new Set(["fn", "fnUntraced", "fnUntracedEager"])

const isCacheConstruction = (context: Context, callee: ESTree.Node): boolean =>
  isEffectMember(context, callee, "Effect", CACHED) ||
  CACHE_MODULES.some((module) =>
    isEffectMember(context, callee, module, CACHE_CONSTRUCTORS)
  )

/** `(id) => Effect.gen(…)` or `return Effect.gen(…)`: the generator runs again on every call of that function. */
const isFunctionResult = (call: ESTree.CallExpression): boolean => {
  const { parent } = call
  return (
    parent.type === "ReturnStatement" ||
    (parent.type === "ArrowFunctionExpression" && parent.body === call)
  )
}

/** A function bound to a name (`const read = () => …`, `function read() {}`), which its owner may call any number of times. */
const isNamedHelper = (fn: FunctionNode): boolean =>
  fn.type === "FunctionDeclaration" || fn.parent.type === "VariableDeclarator"

/**
 * The nearest enclosing function that decides: an `Effect.gen` body builds
 * state once for its owner, unless a function returns that `Effect.gen` or a
 * named helper inside it does the construction; an `Effect.fn` body or an
 * object-literal method runs on every call.
 */
const runsPerCall = (
  context: Context,
  node: ESTree.Node,
  insideHelper = false
): boolean => {
  let helper = insideHelper
  for (let current = node.parent; current !== null; current = current.parent) {
    if (!isFunctionNode(current)) {
      continue
    }
    const { parent } = current
    if (
      parent.type === "CallExpression" &&
      parent.arguments.some((argument) => argument === current)
    ) {
      const { callee } = parent
      if (isEffectMember(context, callee, "Effect", GEN)) {
        return (
          helper ||
          (isFunctionResult(parent) && runsPerCall(context, parent, helper))
        )
      }
      if (
        isEffectMember(context, callee, "Effect", FN) ||
        (callee.type === "CallExpression" &&
          isEffectMember(context, callee.callee, "Effect", FN))
      ) {
        return true
      }
    }
    if (
      (parent.type === "Property" && parent.value === current) ||
      parent.type === "MethodDefinition"
    ) {
      return true
    }
    helper ||= isNamedHelper(current)
  }
  return false
}

export const noPerCallCacheConstruction: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow building a cache (`Effect.cached*`, `Cache.make`, `ScopedCache.make`, `RcMap.make`) inside an operation that runs per call.",
    },
    schema: [],
    messages: {
      perCall:
        "Build the cache once, in its owning layer, and close over it. Constructing it inside an operation creates fresh cache state on every call.",
    },
  },
  createOnce(context) {
    return {
      before() {
        const { text } = context.sourceCode
        return text.includes("cached") || text.includes("make")
      },
      CallExpression(node) {
        if (
          isCacheConstruction(context, node.callee) &&
          runsPerCall(context, node)
        ) {
          context.report({ node, messageId: "perCall" })
        }
      },
    }
  },
})
