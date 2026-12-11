import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import {
  findInSubtree,
  isFunctionNode,
  propertyNamed,
  staticMemberName,
  unwrapChain,
  unwrapExpression,
  walk,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { mutationOptionObject } from "../internal/tanstack.ts"

const CACHE_WRITES: ReadonlySet<string> = new Set([
  "setQueryData",
  "setQueriesData",
])

const isMethodCall = (
  node: ESTree.Node,
  methods: ReadonlySet<string>
): boolean => {
  const unwrapped = unwrapChain(node)
  return (
    unwrapped.type === "CallExpression" &&
    methods.has(staticMemberName(unwrapChain(unwrapped.callee)) ?? "")
  )
}

const CANCEL: ReadonlySet<string> = new Set(["cancelQueries"])

const isCacheWrite = (node: ESTree.Node): boolean =>
  isMethodCall(node, CACHE_WRITES)

const awaitsCancelBefore = (
  onMutate: FunctionNode,
  write: ESTree.Node
): boolean =>
  findInSubtree(
    onMutate,
    (node) =>
      node.type === "AwaitExpression" &&
      node.range[1] <= write.range[0] &&
      findInSubtree(node.argument, (inner) => isMethodCall(inner, CANCEL)) !==
        undefined
  ) !== undefined

/** Whether `onMutate` returns something other than a cache write's own result, which is the new data, not a snapshot. */
const returnsSnapshot = (onMutate: FunctionNode): boolean => {
  const { body } = onMutate
  if (body === null) {
    return false
  }
  if (body.type !== "BlockStatement") {
    return !isCacheWrite(unwrapExpression(body))
  }
  let found = false
  walk(body, (node) => {
    if (found || isFunctionNode(node)) {
      return false
    }
    if (
      node.type === "ReturnStatement" &&
      node.argument !== null &&
      !isCacheWrite(node.argument)
    ) {
      found = true
    }
    return undefined
  })
  return found
}

export const optimisticUpdateComplete: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require a mutation whose `onMutate` writes the query cache to await `cancelQueries` before the write, return a snapshot, and roll back in `onError`.",
    },
    schema: [],
    messages: {
      cancelFirst:
        "Await `queryClient.cancelQueries({ queryKey })` before this first cache write. A refetch already in flight can otherwise land after it and revert the optimistic value.",
      returnSnapshot:
        "Return the snapshot from `onMutate`, `return { previous }`. It reaches `onError` as its context argument, the only record of what to restore.",
      rollback:
        "Add an `onError` that writes the `onMutate` snapshot back. Without it a failed mutation leaves the optimistic value in the cache.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("onMutate")
      },
      CallExpression(node) {
        const options = mutationOptionObject(context, node)
        const onMutate = propertyNamed(options, "onMutate")?.value
        const fn =
          onMutate === undefined ? undefined : unwrapExpression(onMutate)
        if (options === undefined || !isFunctionNode(fn)) {
          return
        }
        const write = findInSubtree(fn, isCacheWrite)
        if (write === undefined) {
          return
        }
        if (!returnsSnapshot(fn)) {
          context.report({ node: fn, messageId: "returnSnapshot" })
        }
        const spreads = options.properties.some(
          (property) => property.type === "SpreadElement"
        )
        if (propertyNamed(options, "onError") === undefined && !spreads) {
          context.report({ node: fn, messageId: "rollback" })
        }
        if (!awaitsCancelBefore(fn, write)) {
          context.report({ node: write, messageId: "cancelFirst" })
        }
      },
    }
  },
})
