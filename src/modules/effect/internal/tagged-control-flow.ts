import type { ESTree } from "@oxlint/plugins"

import { staticMemberName } from "../../../lib/ast.ts"
import { classifySource } from "../../../lib/effect-imports.ts"

export interface TagComparison {
  readonly subject: string
  readonly tag: string
}

/** The dotted path a subject spells: `event`, `this`, `event.payload`. */
const expressionKey = (node: ESTree.Node): string | undefined => {
  if (node.type === "Identifier") {
    return node.name
  }
  if (node.type === "ThisExpression") {
    return "this"
  }
  const property = staticMemberName(node)
  if (node.type !== "MemberExpression" || property === undefined) {
    return undefined
  }
  const object = expressionKey(node.object)
  return object === undefined ? undefined : `${object}.${property}`
}

export const taggedSubject = (node: ESTree.Node): string | undefined =>
  node.type === "MemberExpression" && staticMemberName(node) === "_tag"
    ? expressionKey(node.object)
    : undefined

const orientedComparison = (
  subjectSide: ESTree.Node,
  tagSide: ESTree.Node
): TagComparison | undefined => {
  const subject = taggedSubject(subjectSide)
  return subject !== undefined &&
    tagSide.type === "Literal" &&
    typeof tagSide.value === "string"
    ? { subject, tag: tagSide.value }
    : undefined
}

export const tagComparison = (node: ESTree.Node): TagComparison | undefined =>
  node.type === "BinaryExpression" && node.operator === "==="
    ? (orientedComparison(node.left, node.right) ??
      orientedComparison(node.right, node.left))
    : undefined

export const hasOneTaggedSubject = (
  comparisons: ReadonlyArray<TagComparison>
): boolean => {
  const [first] = comparisons
  return (
    first !== undefined &&
    comparisons.length >= 2 &&
    comparisons.every((comparison) => comparison.subject === first.subject)
  )
}

/** The Effect replacement is a fix only where the file already uses Effect. */
export const importsEffect = (program: ESTree.Program): boolean =>
  program.body.some(
    (statement) =>
      statement.type === "ImportDeclaration" &&
      classifySource(statement.source.value) !== undefined
  )
