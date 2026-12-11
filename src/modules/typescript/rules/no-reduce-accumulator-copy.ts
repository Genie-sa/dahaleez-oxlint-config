import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import { unwrapExpression } from "../../../lib/ast.ts"
import { isKnownArray, methodCall } from "../../../lib/known-arrays.ts"
import type { MethodCall } from "../../../lib/known-arrays.ts"
import {
  constInitializerOf,
  isGlobalNamed,
  isReassigned,
  variableOf,
} from "../../../lib/scope.ts"

/** Array methods that return a fresh copy of their receiver. */
const ARRAY_COPIES: ReadonlySet<string> = new Set([
  "concat",
  "slice",
  "toReversed",
  "toSorted",
  "toSpliced",
  "with",
])

const REDUCERS: ReadonlySet<string> = new Set(["reduce", "reduceRight"])

interface Reducer {
  readonly accumulator: Variable
  readonly initialValue: ESTree.Node | undefined
}

type Callback = ESTree.ArrowFunctionExpression | ESTree.Function

/** The call `callback` is passed to, looking through TypeScript wrappers around the callback. */
const ownerCall = (callback: Callback): ESTree.CallExpression | undefined => {
  let { parent } = callback
  while (
    parent.type === "TSAsExpression" ||
    parent.type === "TSSatisfiesExpression" ||
    parent.type === "TSNonNullExpression" ||
    parent.type === "TSTypeAssertion"
  ) {
    parent = parent.parent
  }
  return parent.type === "CallExpression" ? parent : undefined
}

const accumulatorOf = (
  context: Context,
  callback: Callback
): Variable | undefined => {
  const [first] = callback.params
  const identifier = first?.type === "AssignmentPattern" ? first.left : first
  if (identifier?.type !== "Identifier") {
    return undefined
  }
  return context.sourceCode
    .getDeclaredVariables(callback)
    .find((variable) => variable.identifiers.includes(identifier))
}

/** The reducer whose callback directly encloses `node`, without crossing another function. */
const enclosingReducer = (
  context: Context,
  node: ESTree.Node
): Reducer | undefined => {
  for (let current = node.parent; current !== null; current = current.parent) {
    if (current.type === "FunctionDeclaration") {
      return undefined
    }
    if (
      current.type !== "ArrowFunctionExpression" &&
      current.type !== "FunctionExpression"
    ) {
      continue
    }
    const owner = ownerCall(current)
    const method = owner === undefined ? undefined : methodCall(owner)
    const [callback, initialValue, ...extra] = owner?.arguments ?? []
    if (
      method === undefined ||
      !REDUCERS.has(method.name) ||
      extra.length > 0 ||
      callback === undefined ||
      unwrapExpression(callback) !== current
    ) {
      return undefined
    }
    const accumulator = accumulatorOf(context, current)
    return accumulator === undefined ? undefined : { accumulator, initialValue }
  }
  return undefined
}

/** `node` is the accumulator, or a never-reassigned `const` that holds it. */
const readsAccumulator = (
  context: Context,
  node: ESTree.Node,
  accumulator: Variable,
  seen: ReadonlySet<Variable> = new Set()
): boolean => {
  const unwrapped = unwrapExpression(node)
  if (unwrapped.type !== "Identifier") {
    return false
  }
  const variable = variableOf(context, unwrapped)
  if (variable === undefined || seen.has(variable)) {
    return false
  }
  if (variable === accumulator) {
    return true
  }
  const initializer = isReassigned(variable)
    ? undefined
    : constInitializerOf(variable)
  return (
    initializer !== undefined &&
    readsAccumulator(
      context,
      initializer,
      accumulator,
      new Set([...seen, variable])
    )
  )
}

const copiesAccumulator = (
  context: Context,
  call: ESTree.CallExpression,
  method: MethodCall,
  reducer: Reducer
): boolean => {
  const isAccumulator = (node: ESTree.Node): boolean =>
    readsAccumulator(context, node, reducer.accumulator)
  const [first, ...rest] = call.arguments
  if (method.name === "assign") {
    return (
      isGlobalNamed(context, method.receiver, "Object") &&
      first !== undefined &&
      unwrapExpression(first).type === "ObjectExpression" &&
      rest.some((argument) => isAccumulator(argument))
    )
  }
  if (method.name === "from") {
    return (
      isGlobalNamed(context, method.receiver, "Array") &&
      first !== undefined &&
      isAccumulator(first)
    )
  }
  return (
    ARRAY_COPIES.has(method.name) &&
    reducer.initialValue !== undefined &&
    isKnownArray(context, reducer.initialValue) &&
    isAccumulator(method.receiver)
  )
}

export const noReduceAccumulatorCopy: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow copying a reducer's accumulator with `Object.assign`, `Array.from` or an array copy method on every step.",
    },
    schema: [],
    messages: {
      accumulatorCopy:
        "Copying the accumulator on every step makes this reduce quadratic. Start from a fresh accumulator, push or assign into it and return it, or build the result with `flatMap` or a `for…of` loop.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("reduce")
      },
      CallExpression(node) {
        const method = methodCall(node)
        if (
          method === undefined ||
          (method.name !== "assign" &&
            method.name !== "from" &&
            !ARRAY_COPIES.has(method.name))
        ) {
          return
        }
        const reducer = enclosingReducer(context, node)
        if (
          reducer !== undefined &&
          copiesAccumulator(context, node, method, reducer)
        ) {
          context.report({ node, messageId: "accumulatorCopy" })
        }
      },
    }
  },
})
