import type { Context, ESTree, VisitorWithHooks } from "@oxlint/plugins"

import {
  calleeName,
  contains,
  isFunctionNode,
  nearestFunction,
  walk,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { functionOf } from "../../../lib/scope.ts"
import { reactMember } from "../../react/internal/react-imports.ts"
import {
  callsParent,
  inputsOf,
  ownerOf,
  resolveBinding,
  setterOf,
} from "./bindings.ts"
import type { Inputs, Owner, State } from "./bindings.ts"

interface Call {
  readonly node: ESTree.CallExpression
  readonly inputs: Inputs
}

interface Update extends Call {
  readonly state: State
}

interface Analysis {
  readonly node: ESTree.CallExpression
  readonly owner: Owner
  readonly deps: Inputs | undefined
  readonly mount: boolean
  readonly cleanup: boolean
  readonly updates: ReadonlyArray<Update>
  readonly notifications: ReadonlyArray<Call>
  readonly guards: ReadonlyArray<{
    readonly test: ESTree.Node
    readonly inputs: Inputs
  }>
  readonly subscriptions: ReadonlyMap<State, ESTree.CallExpression>
}

interface Setup {
  readonly calls: Array<ESTree.CallExpression>
  readonly conditions: Array<ESTree.Node>
  readonly returns: Array<ESTree.Node>
}

/** Only immediate calls run during setup. Registered callbacks and cleanup run later. */
const setupOf = (
  context: Context,
  owner: Owner,
  callback: FunctionNode
): Setup => {
  const calls: Array<ESTree.CallExpression> = []
  const conditions: Array<ESTree.Node> = []
  const returns: Array<ESTree.Node> = []
  const functions = new Set([callback])
  for (const fn of functions) {
    if (fn.body === null || fn.async) {
      continue
    }
    walk(fn.body, (node) => {
      if (
        isFunctionNode(node) ||
        node.type === "AwaitExpression" ||
        (node.type === "UnaryExpression" && node.operator === "void")
      ) {
        return false
      }
      if (node.type === "IfStatement" && node.alternate === null) {
        conditions.push(node.test)
      }
      if (
        fn === callback &&
        node.type === "ReturnStatement" &&
        node.argument !== null
      ) {
        returns.push(node.argument)
      }
      if (node.type === "CallExpression") {
        calls.push(node)
        const helper = functionOf(context, node.callee)
        if (
          helper !== undefined &&
          contains(owner.fn, helper) &&
          helper !== owner.fn
        ) {
          functions.add(helper)
        }
      }
      return true
    })
  }
  return { calls, conditions, returns }
}

const listenerMethods: ReadonlySet<string> = new Set([
  "addListener",
  "addEventListener",
  "on",
])

const subscriptionCallback = (
  call: ESTree.CallExpression,
  setup: Setup
): ESTree.Argument | undefined => {
  const name = calleeName(call)
  if (name !== undefined && listenerMethods.has(name)) {
    return call.arguments[1] ?? call.arguments[0]
  }
  return name === "subscribe" || setup.returns.includes(call)
    ? call.arguments[0]
    : undefined
}

const handlerCalls = (
  context: Context,
  owner: Owner,
  callback: ESTree.Node
): ReadonlyArray<ESTree.CallExpression> => {
  const handler = functionOf(context, callback)
  if (
    handler === undefined ||
    handler === owner.fn ||
    !contains(owner.fn, handler)
  ) {
    return []
  }
  return setupOf(context, owner, handler).calls
}

/** Ordinary listeners count only if setup also calls the handler to read the initial snapshot. */
const subscriptionsOf = (
  context: Context,
  owner: Owner,
  setup: Setup
): ReadonlyMap<State, ESTree.CallExpression> => {
  const subscribed = new Map<State, ESTree.CallExpression>()
  for (const call of setup.calls) {
    const callback = subscriptionCallback(call, setup)
    if (callback === undefined) {
      continue
    }
    const store = calleeName(call) === "subscribe"
    const setter = setterOf(context, owner, callback)
    if (setter !== undefined && store) {
      subscribed.set(setter, call)
      continue
    }
    for (const update of handlerCalls(context, owner, callback)) {
      if (!store && !setup.calls.includes(update)) {
        continue
      }
      const state = setterOf(context, owner, update.callee)
      if (state !== undefined) {
        subscribed.set(state, update)
      }
    }
  }
  return subscribed
}

const analyze = (
  context: Context,
  node: ESTree.CallExpression
): Analysis | undefined => {
  const [first, second] = node.arguments
  if (
    first === undefined ||
    reactMember(context, node.callee) !== "useEffect"
  ) {
    return undefined
  }
  const fn = nearestFunction(node)
  const callback = functionOf(context, first)
  if (fn === undefined || callback === undefined) {
    return undefined
  }
  const owner = ownerOf(context, fn)
  if (owner === undefined) {
    return undefined
  }
  const setup = setupOf(context, owner, callback)
  const cleanup =
    setup.returns.length > 0 ||
    (callback.body?.type === "CallExpression" &&
      calleeName(callback.body) === "subscribe")
  const dependencies =
    second === undefined ? undefined : resolveBinding(context, second)
  const elements =
    dependencies?.type === "ArrayExpression" ? dependencies.elements : undefined
  const updates: Array<Update> = []
  const notifications: Array<Call> = []
  for (const call of setup.calls) {
    const state = setterOf(context, owner, call.callee)
    if (state !== undefined) {
      updates.push({
        node: call,
        state,
        inputs: inputsOf(context, owner, call.arguments),
      })
    } else if (callsParent(context, owner, call.callee)) {
      notifications.push({
        node: call,
        inputs: inputsOf(context, owner, call.arguments),
      })
    }
  }
  return {
    node,
    owner,
    cleanup,
    updates,
    notifications,
    deps:
      elements === undefined ? undefined : inputsOf(context, owner, elements),
    mount:
      elements?.every(
        (element) =>
          element !== null && setterOf(context, owner, element) !== undefined
      ) === true,
    guards: setup.conditions.map((test) => ({
      test,
      inputs: inputsOf(context, owner, [test]),
    })),
    subscriptions: cleanup ? subscriptionsOf(context, owner, setup) : new Map(),
  }
}

/** All enabled rules share a single analysis for each effect. Weak keys release it with the file's AST. */
const effects = new WeakMap<ESTree.CallExpression, Analysis | null>()

export const visitEffects = (
  context: Context,
  check: (effect: Analysis) => void
): VisitorWithHooks => ({
  before: () => context.sourceCode.text.includes("useEffect"),
  CallExpression(node) {
    let effect = effects.get(node)
    if (effect === undefined) {
      effect = analyze(context, node) ?? null
      effects.set(node, effect)
    }
    if (effect !== null) {
      check(effect)
    }
  },
})
