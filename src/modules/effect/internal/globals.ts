import type { Context, ESTree, Scope } from "@oxlint/plugins"

import { ancestors, isFunctionNode, keyName } from "../../../lib/ast.ts"
import { isEffectMember, isEffectSource } from "../../../lib/effect-imports.ts"
import { importsFrom } from "../../../lib/imports.ts"

/**
 * `identifier` reads a global: a reference that no declaration in the file
 * binds. A property key, a member name or a shadowing local never matches.
 */
export const isGlobalReference = (
  context: Context,
  identifier: ESTree.Node
): boolean => {
  for (
    let scope: Scope | null = context.sourceCode.getScope(identifier);
    scope !== null;
    scope = scope.upper
  ) {
    const reference = scope.references.find(
      (candidate) => candidate.identifier === identifier
    )
    if (reference !== undefined) {
      return reference.resolved === null || reference.resolved.defs.length === 0
    }
  }
  return false
}

/** The file imports from `effect` or an `@effect/*` package. */
export const importsEffect = (context: Context): boolean =>
  importsFrom(context.sourceCode.ast, isEffectSource)

const BRIDGES: ReadonlySet<string> = new Set(["promise", "tryPromise"])

const isBridgeCall = (context: Context, node: ESTree.Node | null): boolean =>
  node?.type === "CallExpression" &&
  isEffectMember(context, node.callee, "Effect", BRIDGES)

/** The thunk Effect hands a Promise to: `Effect.promise(fn)`, `Effect.tryPromise(fn)`, `Effect.tryPromise({ try: fn })`. */
const isPromiseBridge = (context: Context, fn: ESTree.Node): boolean => {
  const { parent } = fn
  if (isBridgeCall(context, parent)) {
    return true
  }
  return (
    parent?.type === "Property" &&
    parent.value === fn &&
    keyName(parent.key, parent.computed) === "try" &&
    isBridgeCall(context, parent.parent.parent)
  )
}

/** `node` sits inside a function Effect turns into an Effect through `Effect.promise` or `Effect.tryPromise`. */
export const insidePromiseBridge = (
  context: Context,
  node: ESTree.Node
): boolean =>
  (isFunctionNode(node) && isPromiseBridge(context, node)) ||
  [...ancestors(node)].some(
    (ancestor) => isFunctionNode(ancestor) && isPromiseBridge(context, ancestor)
  )
