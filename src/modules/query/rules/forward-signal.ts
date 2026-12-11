import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import {
  calleeName,
  contains,
  isFunctionNode,
  keyName,
  propertyNamed,
  staticMemberName,
  unwrapChain,
  unwrapExpression,
  walk,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { variableOf } from "../../../lib/scope.ts"
import { tsrsServices } from "../../../lib/tsrs.ts"
import { isGlobalFetch } from "../internal/fetch.ts"
import { queryFunctions, queryOptionObjects } from "../internal/tanstack.ts"

const PROMISE_CHAIN: ReadonlySet<string> = new Set(["then", "catch", "finally"])

interface Request {
  readonly call: ESTree.CallExpression
  /** A global `fetch`, which takes a signal for sure; anything else is checked for a promise result when types are on. */
  readonly isFetch: boolean
}

const variablesWithin = (
  context: Context,
  fn: FunctionNode,
  node: ESTree.Node
): ReadonlyArray<Variable> =>
  context.sourceCode
    .getDeclaredVariables(fn)
    .filter((variable) =>
      variable.identifiers.some((identifier) => contains(node, identifier))
    )

/** A read of the context that can carry its signal on: anything but `context.pageParam` and other non-`signal` members. */
const carriesSignal = (reference: {
  readonly identifier: ESTree.Node
}): boolean => {
  const { parent } = reference.identifier
  return (
    parent?.type !== "MemberExpression" ||
    parent.object !== reference.identifier ||
    staticMemberName(parent) === "signal"
  )
}

/**
 * Whether `fn` hands its context's `signal` on to anything: it reads the
 * destructured `signal`, a rest of the context, or the context itself other
 * than through a non-`signal` member. `undefined` when the parameter's shape
 * is too unusual to tell.
 */
const forwardsSignal = (
  context: Context,
  fn: FunctionNode
): boolean | undefined => {
  const [first] = fn.params
  if (first === undefined) {
    return false
  }
  const parameter = first.type === "AssignmentPattern" ? first.left : first
  if (parameter.type === "Identifier") {
    return variablesWithin(context, fn, parameter).some((variable) =>
      variable.references.some(
        (reference) => reference.isRead() && carriesSignal(reference)
      )
    )
  }
  if (parameter.type !== "ObjectPattern") {
    return undefined
  }
  const carriers = parameter.properties.filter(
    (property) =>
      property.type === "RestElement" ||
      keyName(property.key, property.computed) === "signal"
  )
  return carriers.some((carrier) =>
    variablesWithin(context, fn, carrier).some((variable) =>
      variable.references.some((reference) => reference.isRead())
    )
  )
}

const rootOf = (node: ESTree.Node): ESTree.Node => {
  const unwrapped = unwrapChain(node)
  return unwrapped.type === "MemberExpression"
    ? rootOf(unwrapped.object)
    : unwrapped
}

/** Built-ins a query function calls to shape data, none of which takes a signal. */
const BUILT_INS: ReadonlySet<string> = new Set([
  "Array",
  "JSON",
  "Map",
  "Math",
  "Number",
  "Object",
  "Promise",
  "Set",
  "String",
  "structuredClone",
])

/** A call of a built-in, or of a value the query function itself produced: `Promise.all(…)`, `response.json()`. */
const isLocalOrBuiltIn = (
  context: Context,
  fn: FunctionNode,
  call: ESTree.CallExpression
): boolean => {
  const root = rootOf(call.callee)
  if (root.type !== "Identifier") {
    return false
  }
  const variable = variableOf(context, root)
  if (variable === undefined || variable.defs.length === 0) {
    return BUILT_INS.has(root.name)
  }
  return variable.defs.some(({ node }) => contains(fn, node))
}

/** The call a returned or awaited value comes from, through `.then` / `.catch` / `.finally`. */
const sourceCall = (
  context: Context,
  fn: FunctionNode,
  node: ESTree.Node
): ESTree.CallExpression | undefined => {
  let current = unwrapChain(unwrapExpression(node))
  while (
    current.type === "CallExpression" &&
    PROMISE_CHAIN.has(staticMemberName(unwrapChain(current.callee)) ?? "")
  ) {
    const callee = unwrapChain(current.callee)
    if (callee.type !== "MemberExpression") {
      break
    }
    current = unwrapChain(unwrapExpression(callee.object))
  }
  if (current.type !== "CallExpression") {
    return undefined
  }
  return isLocalOrBuiltIn(context, fn, current) ? undefined : current
}

const requestsIn = (
  context: Context,
  fn: FunctionNode
): ReadonlyArray<Request> => {
  const found = new Map<ESTree.CallExpression, Request>()
  walk(fn, (node) => {
    if (node.type === "CallExpression" && isGlobalFetch(context, node)) {
      found.set(node, { call: node, isFetch: true })
    }
    return undefined
  })
  const values: Array<ESTree.Node> = []
  const { body } = fn
  if (body !== null && body.type !== "BlockStatement") {
    values.push(body)
  }
  walk(fn, (node) => {
    if (node !== fn && isFunctionNode(node)) {
      return false
    }
    if (node.type === "ReturnStatement" && node.argument !== null) {
      values.push(node.argument)
    }
    if (node.type === "AwaitExpression") {
      values.push(node.argument)
    }
    return undefined
  })
  for (const value of values) {
    const unwrapped = unwrapExpression(value)
    const call = sourceCall(
      context,
      fn,
      unwrapped.type === "AwaitExpression" ? unwrapped.argument : unwrapped
    )
    if (call !== undefined && !found.has(call)) {
      found.set(call, { call, isFetch: false })
    }
  }
  return [...found.values()]
}

export const forwardSignal: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require an inline `queryFn` that calls `fetch` or a request function to take the `signal` from its context and pass it on.",
    },
    schema: [],
    messages: {
      forwardSignal:
        "Take `{ signal }` in this `queryFn` and pass it to `{{callee}}`, on through to the request. TanStack Query aborts the signal when the query is cancelled or nothing observes it, and only a request that received it stops.",
    },
  },
  createOnce(context) {
    let pending: Array<Request> = []
    const report = ({ call }: Request): void => {
      context.report({
        node: call,
        messageId: "forwardSignal",
        data: { callee: calleeName(call) ?? "the request" },
      })
    }
    return {
      before() {
        pending = []
        return context.sourceCode.text.includes("queryFn")
      },
      CallExpression(node) {
        for (const options of queryOptionObjects(context, node, {
          factories: true,
        })) {
          for (const fn of queryFunctions(
            propertyNamed(options, "queryFn")?.value
          )) {
            if (forwardsSignal(context, fn) !== false) {
              continue
            }
            for (const request of requestsIn(context, fn)) {
              if (request.isFetch) {
                report(request)
              } else {
                pending.push(request)
              }
            }
          }
        }
      },
      "Program:exit"() {
        if (pending.length === 0) {
          return
        }
        const services = tsrsServices(context)
        const asynchronous = services?.run((file) => {
          const found = file
            .typesOf(pending.map(({ call }) => call))
            .flatMap((type, index) => {
              const request = pending[index]
              return type === undefined || request === undefined
                ? []
                : [{ type, request }]
            })
          const thens = file.batch(
            found.map(({ type }) => type.getProperty.gen("then"))
          )
          return new Set(
            found
              .filter(
                ({ type }, index) =>
                  (type.flags & file.flags.Any) !== 0 ||
                  thens[index] !== undefined
              )
              .map(({ request }) => request)
          )
        })
        for (const request of pending) {
          if (asynchronous === undefined || asynchronous.has(request)) {
            report(request)
          }
        }
      },
    }
  },
})
