import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { isFunctionNode } from "../../../lib/ast.ts"
import {
  hasOneTaggedSubject,
  importsEffect,
  tagComparison,
  taggedSubject,
} from "../internal/tagged-control-flow.ts"
import type { TagComparison } from "../internal/tagged-control-flow.ts"

type Exit = "return" | "throw"

/** How a statement always leaves its function: by `return`, by `throw`, or `undefined` when it can fall through. */
const exitOf = (statement: ESTree.Statement): Exit | undefined => {
  if (statement.type === "ReturnStatement") {
    return "return"
  }
  if (statement.type === "ThrowStatement") {
    return "throw"
  }
  const last =
    statement.type === "BlockStatement" ? statement.body.at(-1) : undefined
  return last === undefined ? undefined : exitOf(last)
}

/** Every branch leaves, and at least one returns: a dispatch that computes a value rather than a run of validations. */
const isDispatch = (exits: ReadonlyArray<Exit | undefined>): boolean =>
  exits.every((exit) => exit !== undefined) && exits.includes("return")

const isStringCase = (switchCase: ESTree.SwitchCase): boolean =>
  switchCase.test?.type === "Literal" &&
  typeof switchCase.test.value === "string"

const isCompleteSwitchTransformation = (
  node: ESTree.SwitchStatement
): boolean => {
  const bodies = node.cases.filter(
    (switchCase) => switchCase.consequent.length > 0
  )
  const last = node.cases.at(-1)
  return (
    bodies.length >= 2 &&
    endsFunction(node) &&
    last !== undefined &&
    last.consequent.length > 0 &&
    taggedSubject(node.discriminant) !== undefined &&
    node.cases.every((switchCase) => isStringCase(switchCase)) &&
    isDispatch(
      bodies.map((switchCase) => {
        const final = switchCase.consequent.at(-1)
        return final === undefined ? undefined : exitOf(final)
      })
    )
  )
}

const isPlainIf = (
  statement: ESTree.Statement
): statement is ESTree.IfStatement =>
  statement.type === "IfStatement" && statement.alternate === null

const isDistinctTagDispatch = (
  branches: ReadonlyArray<ESTree.IfStatement>
): boolean => {
  const comparisons: Array<TagComparison> = []
  for (const branch of branches) {
    const comparison = tagComparison(branch.test)
    if (comparison === undefined) {
      return false
    }
    comparisons.push(comparison)
  }
  return (
    isDispatch(branches.map((branch) => exitOf(branch.consequent))) &&
    hasOneTaggedSubject(comparisons) &&
    new Set(comparisons.map((comparison) => comparison.tag)).size ===
      comparisons.length
  )
}

/** The function body `node` is a statement of: falling off its end leaves the function, so a dispatch there has no fallback. */
const functionBody = (
  node: ESTree.Statement
): ReadonlyArray<ESTree.Node> | undefined => {
  const { parent } = node
  return parent.type === "BlockStatement" && isFunctionNode(parent.parent)
    ? parent.body
    : undefined
}

const endsFunction = (node: ESTree.Statement): boolean =>
  functionBody(node)?.at(-1) === node

const isCompleteIfTransformation = (node: ESTree.IfStatement): boolean => {
  if (!endsFunction(node)) {
    return false
  }
  const chain = [node]
  let current = node
  while (current.alternate?.type === "IfStatement") {
    current = current.alternate
    chain.push(current)
  }
  return current.alternate === null && isDistinctTagDispatch(chain)
}

const isCompleteSequentialIfTransformation = (
  node: ESTree.IfStatement
): boolean => {
  const siblings = functionBody(node)
  if (!isPlainIf(node) || siblings === undefined) {
    return false
  }
  const index = siblings.indexOf(node)
  const run = siblings.slice(index)
  const previous = siblings[index - 1]
  const continuesRun =
    previous?.type === "IfStatement" &&
    isPlainIf(previous) &&
    exitOf(previous.consequent) !== undefined &&
    tagComparison(previous.test)?.subject === tagComparison(node.test)?.subject
  const guards = run.filter(
    (statement): statement is ESTree.IfStatement =>
      statement.type === "IfStatement" && isPlainIf(statement)
  )
  return (
    guards.length === run.length &&
    !continuesRun &&
    isDistinctTagDispatch(guards)
  )
}

export const preferMatchTagsExhaustive: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require `Match.tagsExhaustive` in place of a `switch` or `if` chain that dispatches on every `_tag` without a fallback.",
    },
    schema: [],
    messages: {
      tagsExhaustive:
        "Dispatch with `Match.type<T>().pipe(Match.tagsExhaustive({ … }))` (or `Match.valueTags`) so a new tagged variant requires a new case.",
    },
  },
  createOnce(context) {
    let effectFile = false
    return {
      Program(node) {
        effectFile = importsEffect(node)
      },
      SwitchStatement(node) {
        if (effectFile && isCompleteSwitchTransformation(node)) {
          context.report({ node, messageId: "tagsExhaustive" })
        }
      },
      IfStatement(node) {
        if (
          effectFile &&
          (isCompleteIfTransformation(node) ||
            isCompleteSequentialIfTransformation(node))
        ) {
          context.report({ node, messageId: "tagsExhaustive" })
        }
      },
    }
  },
})
