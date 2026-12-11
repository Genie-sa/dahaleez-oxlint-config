import type { Context, ESTree } from "@oxlint/plugins"

import {
  contains,
  isFunctionNode,
  memberName,
  unwrapChain,
  walk,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { constValue, isGlobalNamed, variableOf } from "../../../lib/scope.ts"

const GLOBAL_OBJECTS: ReadonlyArray<string> = ["window", "globalThis", "self"]

export const isWindowObject = (context: Context, node: ESTree.Node): boolean =>
  GLOBAL_OBJECTS.some((name) => isGlobalNamed(context, node, name))

/** A binding and its static property path, including a single local alias. */
export const referenceKey = (
  context: Context,
  node: ESTree.Node,
  followAlias = true
): string | undefined => {
  const value = unwrapChain(node)
  if (value.type === "MemberExpression") {
    const object = referenceKey(context, value.object, followAlias)
    const property = memberName(value)
    if (object === "window" && property === "document") {
      return "document"
    }
    return object === undefined || property === undefined
      ? undefined
      : `${object}[${JSON.stringify(property)}]`
  }
  if (value.type !== "Identifier") {
    return undefined
  }
  if (followAlias) {
    const alias = constValue(context, value)
    if (alias !== value) {
      const key = referenceKey(context, alias, false)
      if (key !== undefined) {
        return key
      }
    }
  }
  const definition = variableOf(context, value)?.defs[0]
  if (definition !== undefined) {
    return `@${definition.name.range[0]}`
  }
  return GLOBAL_OBJECTS.includes(value.name) ? "window" : value.name
}

const functionOf = (
  context: Context,
  node: ESTree.Node
): FunctionNode | undefined => {
  const value = unwrapChain(constValue(context, unwrapChain(node)))
  if (isFunctionNode(value)) {
    return value
  }
  const declaration =
    value.type === "Identifier"
      ? variableOf(context, value)?.defs[0]?.node
      : undefined
  return declaration?.type === "FunctionDeclaration" ? declaration : undefined
}

interface EffectCalls {
  readonly setup: ReadonlyArray<ESTree.CallExpression>
  /** Absent when the effect does not return an inspectable function. */
  readonly cleanup: ReadonlyArray<ESTree.CallExpression> | undefined
}

/** Follow local calls from setup and cleanup separately, leaving uncalled functions alone. */
export const effectCalls = (
  context: Context,
  effect: FunctionNode,
  followsCallback?: (call: ESTree.CallExpression) => boolean
): EffectCalls => {
  const setup: Array<ESTree.CallExpression> = []
  const cleanups = new Set<FunctionNode>()
  const follow = (node: ESTree.Node, functions: Set<FunctionNode>): void => {
    const fn = functionOf(context, node)
    if (fn !== undefined && contains(effect, fn) && fn !== effect) {
      functions.add(fn)
    }
  }
  const collect = (
    roots: Set<FunctionNode>,
    calls: Array<ESTree.CallExpression>
  ): void => {
    for (const fn of roots) {
      if (fn.body === null) {
        continue
      }
      if (fn === effect && fn.body.type !== "BlockStatement") {
        follow(fn.body, cleanups)
      }
      walk(fn.body, (node) => {
        if (isFunctionNode(node)) {
          return false
        }
        if (
          fn === effect &&
          node.type === "ReturnStatement" &&
          node.argument !== null
        ) {
          follow(node.argument, cleanups)
        }
        if (node.type === "CallExpression") {
          calls.push(node)
          follow(node.callee, roots)
          const [callback] = node.arguments
          if (callback !== undefined && followsCallback?.(node) === true) {
            follow(callback, roots)
          }
        }
        return true
      })
    }
  }
  collect(new Set([effect]), setup)
  if (cleanups.size === 0) {
    return { setup, cleanup: undefined }
  }
  const cleanup: Array<ESTree.CallExpression> = []
  collect(cleanups, cleanup)
  return { setup, cleanup }
}
