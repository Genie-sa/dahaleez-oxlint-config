import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

type Assertion = ESTree.TSAsExpression | ESTree.TSTypeAssertion

const isAssertion = (node: ESTree.Node): node is Assertion =>
  node.type === "TSAsExpression" || node.type === "TSTypeAssertion"

const isConstAssertion = (node: Assertion): boolean =>
  node.typeAnnotation.type === "TSTypeReference" &&
  node.typeAnnotation.typeName.type === "Identifier" &&
  node.typeAnnotation.typeName.name === "const"

/** The expression under non-null assertions, which sit between the links of a chain without changing it: `(x as A)! as B`. */
const skipNonNull = (node: ESTree.Node): ESTree.Node =>
  node.type === "TSNonNullExpression" ? skipNonNull(node.expression) : node

/** Whether `node` is a link of a longer chain, so only the chain's outermost assertion reports. */
const isInnerLink = (node: ESTree.Node): boolean => {
  const parent = node.parent
  if (parent?.type === "TSNonNullExpression") {
    return isInnerLink(parent)
  }
  return parent !== null && isAssertion(parent)
}

/** Two or more assertions in a row, at least one of them not `as const`. */
const isForbiddenChain = (outermost: Assertion): boolean => {
  let count = 0
  let widens = false
  let current = skipNonNull(outermost)
  while (isAssertion(current)) {
    count += 1
    widens ||= !isConstAssertion(current)
    current = skipNonNull(current.expression)
  }
  return count > 1 && widens
}

export const noChainedTypeAssertions: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow chained type assertions (`x as unknown as T`), which discard the value's type and invent a new one.",
    },
    schema: [],
    messages: {
      chained:
        "Keep the value's original type through to its use, or parse untrusted input with a decoder at its boundary; an assertion chain like `as unknown as T` hides every mismatch.",
    },
  },
  createOnce(context) {
    const check = (node: Assertion): void => {
      if (!isInnerLink(node) && isForbiddenChain(node)) {
        context.report({ node, messageId: "chained" })
      }
    }
    return {
      before() {
        const text = context.sourceCode.text
        return text.includes("as") || text.includes("<")
      },
      TSAsExpression: check,
      TSTypeAssertion: check,
    }
  },
})
