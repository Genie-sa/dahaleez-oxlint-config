import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { ancestors, isFunctionNode } from "../../../lib/ast.ts"

const DEFAULT_MAX = 20

/** Structures that cost a point of their own and deepen whatever sits inside them. */
const NESTING_STRUCTURES: ReadonlySet<string> = new Set([
  "IfStatement",
  "SwitchStatement",
  "ForStatement",
  "ForInStatement",
  "ForOfStatement",
  "WhileStatement",
  "DoWhileStatement",
  "CatchClause",
  "ConditionalExpression",
])

/** `??` is a default, not a decision, and `prefer-nullish-coalescing` asks for it. */
const DECIDING_OPERATORS: ReadonlySet<string> = new Set(["&&", "||"])

/** An `else if` is the next branch of the decision above it, so it costs a flat point and deepens nothing. */
const isElseIf = (node: ESTree.Node): boolean =>
  node.type === "IfStatement" &&
  node.parent.type === "IfStatement" &&
  node.parent.alternate === node

/** How deep `node` sits in its own function; a nested function is scored on its own, so extracting one pays off. */
const nestingOf = (node: ESTree.Node): number => {
  let depth = 0
  for (const ancestor of ancestors(node)) {
    if (isFunctionNode(ancestor)) {
      return depth
    }
    if (NESTING_STRUCTURES.has(ancestor.type) && !isElseIf(ancestor)) {
      depth += 1
    }
  }
  return depth
}

export const maxCognitiveComplexity: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Limit each function's cognitive complexity: an `if`, `switch`, loop, `catch` or ternary costs a point plus one per enclosing structure, an `else` or a run of `&&`/`||` a flat point, and `??` nothing.",
    },
    schema: [
      {
        type: "integer",
        minimum: 1,
        default: DEFAULT_MAX,
        description: "Highest cognitive complexity one function may reach.",
      },
    ],
    messages: {
      tooComplex:
        "Extract the deepest branches into functions of their own: this function scores {{total}} cognitive complexity, past {{max}}. Depth is what costs, so an `if` two structures in counts 3.",
    },
  },
  createOnce(context) {
    let max = DEFAULT_MAX
    let score = 0
    const enclosing: Array<number> = []

    const enter = (): void => {
      enclosing.push(score)
      score = 0
    }
    const leave = (node: ESTree.Node): void => {
      const total = score
      score = enclosing.pop() ?? 0
      if (total > max) {
        context.report({ node, messageId: "tooComplex", data: { total, max } })
      }
    }
    const structure = (node: ESTree.Node): void => {
      score += 1 + nestingOf(node)
    }

    return {
      before() {
        const [option] = context.options
        max = typeof option === "number" ? option : DEFAULT_MAX
        score = 0
        enclosing.length = 0
      },
      FunctionDeclaration: enter,
      FunctionExpression: enter,
      ArrowFunctionExpression: enter,
      "FunctionDeclaration:exit": leave,
      "FunctionExpression:exit": leave,
      "ArrowFunctionExpression:exit": leave,
      IfStatement(node) {
        score += isElseIf(node) ? 1 : 1 + nestingOf(node)
        if (node.alternate !== null && node.alternate.type !== "IfStatement") {
          score += 1
        }
      },
      SwitchStatement: structure,
      ForStatement: structure,
      ForInStatement: structure,
      ForOfStatement: structure,
      WhileStatement: structure,
      DoWhileStatement: structure,
      CatchClause: structure,
      ConditionalExpression: structure,
      LogicalExpression(node) {
        if (
          DECIDING_OPERATORS.has(node.operator) &&
          !(
            node.parent.type === "LogicalExpression" &&
            node.parent.operator === node.operator
          )
        ) {
          score += 1
        }
      },
    }
  },
})
