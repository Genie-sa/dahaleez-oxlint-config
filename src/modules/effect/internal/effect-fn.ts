import type { Context, ESTree } from "@oxlint/plugins"

import { isFunctionNode } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"

const FN = new Set(["fn"])
/** Only `Effect.fn` has a name overload (Effect.ts:13665); these always take the body (Effect.ts:13541, 15446). */
const UNTRACED_FN = new Set(["fnUntraced", "fnUntracedEager"])
const GEN = new Set(["gen"])

/**
 * The call that builds an Effect function from its body: `Effect.fn("name")(body, …)`, `Effect.fn(body, …)`,
 * `Effect.fnUntraced(body, …)`, `Effect.fnUntracedEager(body, …)`.
 */
export const isEffectFnCall = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const { callee } = call
  const [body] = call.arguments
  if (body === undefined) {
    return false
  }
  if (callee.type === "CallExpression") {
    const [name] = callee.arguments
    return (
      name !== undefined &&
      !isFunctionNode(name) &&
      isEffectMember(context, callee.callee, "Effect", FN)
    )
  }
  return (
    isEffectMember(context, callee, "Effect", UNTRACED_FN) ||
    (isFunctionNode(body) && isEffectMember(context, callee, "Effect", FN))
  )
}

const asGenerator = (
  node: ESTree.Node | undefined
): ESTree.Function | undefined =>
  node?.type === "FunctionExpression" && node.generator ? node : undefined

/**
 * The generator an Effect runs: the body of an Effect.fn call, or the last argument of `Effect.gen(…)` (after the
 * optional `{ self }`).
 */
export const effectGenerator = (
  context: Context,
  call: ESTree.CallExpression
): ESTree.Function | undefined => {
  if (isEffectFnCall(context, call)) {
    return asGenerator(call.arguments[0])
  }
  return isEffectMember(context, call.callee, "Effect", GEN)
    ? asGenerator(call.arguments.at(-1))
    : undefined
}

/** The generator a `.gen` of `Effect`, `Option` or `Result` drives, all of which take values only through `yield*`. */
export const isDrivenGenerator = (
  context: Context,
  fn: ESTree.Node
): boolean => {
  const call = fn.parent
  if (call?.type !== "CallExpression") {
    return false
  }
  return (
    effectGenerator(context, call) === fn ||
    (call.arguments.at(-1) === fn &&
      (isEffectMember(context, call.callee, "Option", GEN) ||
        isEffectMember(context, call.callee, "Result", GEN)))
  )
}
