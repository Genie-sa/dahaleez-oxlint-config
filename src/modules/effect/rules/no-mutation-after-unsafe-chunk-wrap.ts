import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import {
  isFunctionNode,
  staticMemberName,
  unwrapChain,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { variableOf } from "../../../lib/scope.ts"

const UNSAFE_WRAPS = new Set(["fromArrayUnsafe", "fromNonEmptyArrayUnsafe"])

const MUTATING_ARRAY_METHODS: ReadonlySet<string> = new Set([
  "copyWithin",
  "fill",
  "pop",
  "push",
  "reverse",
  "shift",
  "sort",
  "splice",
  "unshift",
])

/** Where a wrap or a reassignment happened: its source range and the function (or program) that ran it. */
interface Event {
  readonly boundary: ESTree.Node
  readonly start: number
  readonly end: number
}

const localVariable = (
  context: Context,
  expression: ESTree.Node
): Variable | undefined => {
  const node = unwrapExpression(expression)
  if (node.type !== "Identifier") {
    return undefined
  }
  const variable = variableOf(context, node)
  return variable?.defs.some(
    (definition) => definition.type !== "ImportBinding"
  ) === true
    ? variable
    : undefined
}

const executionBoundary = (node: ESTree.Node): ESTree.Node | undefined => {
  for (let current = node.parent; current !== null; current = current.parent) {
    if (isFunctionNode(current) || current.type === "Program") {
      return current
    }
  }
  return undefined
}

/** The boundaries from `node`'s own out to the program, innermost first. */
const boundaryChain = (node: ESTree.Node): ReadonlyArray<ESTree.Node> => {
  const chain: Array<ESTree.Node> = []
  for (
    let boundary = executionBoundary(node);
    boundary !== undefined;
    boundary = executionBoundary(boundary)
  ) {
    chain.push(boundary)
  }
  return chain
}

const eventAt = (node: ESTree.Node): Event | undefined => {
  const boundary = executionBoundary(node)
  return boundary === undefined
    ? undefined
    : { boundary, start: node.range[0], end: node.range[1] }
}

export const noMutationAfterUnsafeChunkWrap: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow mutating an array after `Chunk.fromArrayUnsafe` wrapped it without a copy.",
    },
    schema: [],
    messages: {
      mutationAfterUnsafeWrap:
        "Copy before mutating: this array backs a `Chunk.fromArrayUnsafe` chunk, so mutating it changes the chunk. Wrap it with `Chunk.fromIterable`, or stop mutating the wrapped array.",
    },
  },
  createOnce(context) {
    const wraps = new Map<Variable, Array<Event>>()
    const reassignments = new Map<Variable, Array<Event>>()

    const record = (
      events: Map<Variable, Array<Event>>,
      variable: Variable,
      node: ESTree.Node
    ): void => {
      const event = eventAt(node)
      if (event !== undefined) {
        events.set(variable, [...(events.get(variable) ?? []), event])
      }
    }

    /**
     * A wrap reaches a mutation when the mutation runs in the wrap's function
     * or in a closure inside it, comes after the wrap, and no reassignment on
     * the way in between replaced the array.
     */
    const reportIfWrapped = (
      node: ESTree.Node,
      variable: Variable | undefined
    ): void => {
      if (variable === undefined) {
        return
      }
      const chain = boundaryChain(node)
      const start = node.range[0]
      const replaced = (wrap: Event): boolean => {
        const wrapDepth = chain.indexOf(wrap.boundary)
        return (reassignments.get(variable) ?? []).some((reassignment) => {
          const depth = chain.indexOf(reassignment.boundary)
          return (
            depth !== -1 &&
            depth <= wrapDepth &&
            reassignment.start > wrap.end &&
            reassignment.end < start
          )
        })
      }
      const reached = (wraps.get(variable) ?? []).some(
        (wrap) =>
          chain.includes(wrap.boundary) && wrap.end < start && !replaced(wrap)
      )
      if (reached) {
        context.report({ node, messageId: "mutationAfterUnsafeWrap" })
      }
    }

    return {
      before() {
        wraps.clear()
        reassignments.clear()
      },
      CallExpression(node) {
        const [argument] = node.arguments
        if (
          argument !== undefined &&
          argument.type !== "SpreadElement" &&
          isEffectMember(context, node.callee, "Chunk", UNSAFE_WRAPS)
        ) {
          const wrapped = localVariable(context, argument)
          if (wrapped !== undefined) {
            record(wraps, wrapped, node)
          }
          return
        }
        const callee = unwrapChain(node.callee)
        const method = staticMemberName(callee)
        if (
          callee.type === "MemberExpression" &&
          method !== undefined &&
          MUTATING_ARRAY_METHODS.has(method)
        ) {
          reportIfWrapped(node, localVariable(context, callee.object))
        }
      },
      AssignmentExpression(node) {
        if (node.left.type === "MemberExpression") {
          reportIfWrapped(node, localVariable(context, node.left.object))
          return
        }
        const reassigned =
          node.operator === "=" ? localVariable(context, node.left) : undefined
        if (reassigned !== undefined) {
          record(reassignments, reassigned, node)
        }
      },
      UpdateExpression(node) {
        if (node.argument.type === "MemberExpression") {
          reportIfWrapped(node, localVariable(context, node.argument.object))
        }
      },
    }
  },
})
