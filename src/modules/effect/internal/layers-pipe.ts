import type { Context, ESTree } from "@oxlint/plugins"

import { staticMemberName } from "../../../lib/ast.ts"
import {
  effectRef,
  isEffectMember,
  isEffectModule,
} from "../../../lib/effect-imports.ts"
import type { EffectRef } from "../../../lib/effect-imports.ts"
import { resolveConst } from "./bindings.ts"

const PIPE = new Set(["pipe"])

/** The standalone `pipe` function: `pipe` from `"effect"` or `"effect/Function"`, `Function.pipe`, `E.pipe` (`* as E`). */
export const isPipeFunction = (context: Context, node: ESTree.Node): boolean =>
  isEffectModule(context, node, "pipe") ||
  isEffectMember(context, node, "Function", PIPE)

/** The call is `x.pipe(…)`. */
export const isPipeMethodCall = (
  node: ESTree.Node
): node is ESTree.CallExpression & { callee: ESTree.MemberExpression } =>
  node.type === "CallExpression" &&
  node.callee.type === "MemberExpression" &&
  staticMemberName(node.callee) === "pipe"

/**
 * What a pipeline runs, in order: `a.pipe(f).pipe(g)` and `pipe(a, f, g)`
 * both read as `[a, f, g]`. Any other node is a pipeline of itself.
 */
export const pipeline = (
  context: Context,
  node: ESTree.Node
): ReadonlyArray<ESTree.Node> => {
  if (isPipeMethodCall(node)) {
    return [...pipeline(context, node.callee.object), ...node.arguments]
  }
  if (node.type !== "CallExpression") {
    return [node]
  }
  const [source, ...stages] = node.arguments
  return source !== undefined && isPipeFunction(context, node.callee)
    ? [...pipeline(context, source), ...stages]
    : [node]
}

/** A pipeline with every `const` it starts from followed: `const s = a.pipe(f); s.pipe(g)` reads as `[a, f, g]`. */
export const steps = (
  context: Context,
  node: ESTree.Node
): ReadonlyArray<ESTree.Node> => {
  const resolved = resolveConst(context, node)
  const [source, ...rest] = pipeline(context, resolved)
  if (source === undefined) {
    return rest
  }
  return source === resolved
    ? [source, ...rest]
    : [...steps(context, source), ...rest]
}

/** A step is a call (`Stream.runDrain(s)`, `Effect.repeat(schedule)`) or a bare combinator (`Effect.forever`). */
export const stepRef = (
  context: Context,
  step: ESTree.Node
): EffectRef | undefined =>
  effectRef(context, step.type === "CallExpression" ? step.callee : step)
