import { relative } from "node:path"

import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { ancestors, isFunctionNode } from "../../../lib/ast.ts"

const DEFAULT_MAX = 20
const GENERATED_PATH =
  /(?:^|\/)(?:__generated__|generated|graphql\/types|openapi-gen|vendor(?:ed)?|third[-_]?party)\/|\.(?:gen|generated)\.[cm]?[jt]sx?$|\.d\.[cm]?ts$/iu
const GENERATED_MARKER =
  /@generated\b|\bauto-?generated file\b|\bthis file (?:is|was|has been) (?:automatically )?generated\b|\b(?:code generated|generated (?:graphql )?types|do not (?:edit|modify|change) this file)\b|^generated (?:by|with)\b|^do not edit(?: directly| manually)?[.!]?$/iu

const generatedLine = (line: string): boolean => {
  const body = line.replace(/^[*\s]+/u, "").trim()
  return (
    GENERATED_MARKER.test(body) &&
    !/\b(?:by|with|using|via)\s+(?:an?\s+)?(?:ai|llm|chatgpt|claude|copilot|codex|gemini|cursor)\b/iu.test(
      body
    )
  )
}

/** Only leading comments can mark a file as generated. */
const generated = (context: Context): boolean => {
  const path = relative(context.cwd, context.filename).replaceAll("\\", "/")
  if (GENERATED_PATH.test(path)) {
    return true
  }
  const { sourceCode } = context
  if (!/generated|do not/iu.test(sourceCode.text.slice(0, 2048))) {
    return false
  }
  const start = sourceCode.ast.body[0]?.start ?? 0
  return sourceCode
    .getAllComments()
    .some(
      (comment) =>
        comment.end <= start &&
        comment.end <= 2048 &&
        comment.value.split(/\r?\n/u).some((line) => generatedLine(line))
    )
}

const deepens = (parent: ESTree.Node, child: ESTree.Node): boolean => {
  switch (parent.type) {
    case "IfStatement":
      return (
        parent.consequent === child ||
        (parent.alternate === child && child.type !== "IfStatement")
      )
    case "ConditionalExpression":
      return child !== parent.test
    case "SwitchStatement":
      return child.type === "SwitchCase"
    case "CatchClause":
    case "ForStatement":
    case "ForInStatement":
    case "ForOfStatement":
    case "WhileStatement":
    case "DoWhileStatement":
      return child === parent.body
    default:
      return false
  }
}

/** Count only branches that contain this node in the current function's body. */
const nestingOf = (node: ESTree.Node): number | undefined => {
  let depth = 0
  let child = node
  for (const parent of ancestors(node)) {
    if (isFunctionNode(parent)) {
      return child === parent.body ? depth : undefined
    }
    if (
      parent.type === "ClassDeclaration" ||
      parent.type === "ClassExpression"
    ) {
      return undefined
    }
    if (deepens(parent, child)) {
      depth += 1
    }
    child = parent
  }
  return undefined
}

interface Point {
  readonly node: ESTree.Node
  readonly cost: number
  readonly kind: string
}

const contributors = (points: ReadonlyArray<Point>): string =>
  points
    .toSorted((a, b) => b.cost - a.cost)
    .slice(0, 3)
    .map(({ node, cost, kind }) => `L${node.loc.start.line} +${cost} ${kind}`)
    .join(", ")

const isDecision = (node: ESTree.Node): node is ESTree.LogicalExpression =>
  node.type === "LogicalExpression" && node.operator !== "??"

/** Read operators in source order so a && (b || c) && d counts three runs. */
const logicalRuns = (
  root: ESTree.LogicalExpression,
  points: Array<Point>
): void => {
  let previous: string | undefined
  const visit = (node: ESTree.Node): void => {
    if (!isDecision(node)) {
      return
    }
    visit(node.left)
    if (node.operator !== previous) {
      points.push({ node, cost: 1, kind: node.operator })
      previous = node.operator
    }
    visit(node.right)
  }
  visit(root)
}

export const maxCognitiveComplexity: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Limit cognitive complexity per function body. Branches and loops cost one point plus nesting. Each else, else-if, labeled jump or run of like boolean operators costs one. Skip generated files.",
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
        "Cognitive complexity {{total}} exceeds {{max}}. Start with {{detail}}. Flatten nested branches or extract a helper with a clear responsibility.",
    },
  },
  createOnce(context) {
    let max = DEFAULT_MAX
    let points: Array<Point> = []
    const enclosing: Array<Array<Point>> = []

    const enter = (): void => {
      enclosing.push(points)
      points = []
    }
    const leave = (node: ESTree.Node): void => {
      const body = points
      points = enclosing.pop() ?? []
      const total = body.reduce((sum, point) => sum + point.cost, 0)
      if (total > max) {
        context.report({
          node,
          messageId: "tooComplex",
          data: { total, max, detail: contributors(body) },
        })
      }
    }
    const structure =
      (kind: string) =>
      (node: ESTree.Node): void => {
        const depth = nestingOf(node)
        if (depth !== undefined) {
          points.push({ node, cost: 1 + depth, kind })
        }
      }
    const loop = structure("loop")
    const jump = (
      node: ESTree.BreakStatement | ESTree.ContinueStatement
    ): void => {
      if (node.label !== null && nestingOf(node) !== undefined) {
        points.push({
          node,
          cost: 1,
          kind: node.type === "BreakStatement" ? "break" : "continue",
        })
      }
    }

    return {
      before() {
        const [option] = context.options
        max = typeof option === "number" ? option : DEFAULT_MAX
        points = []
        enclosing.length = 0
        return !generated(context)
      },
      FunctionDeclaration: enter,
      FunctionExpression: enter,
      ArrowFunctionExpression: enter,
      "FunctionDeclaration:exit": leave,
      "FunctionExpression:exit": leave,
      "ArrowFunctionExpression:exit": leave,
      IfStatement(node) {
        const depth = nestingOf(node)
        if (depth === undefined) {
          return
        }
        const chained =
          node.parent.type === "IfStatement" && node.parent.alternate === node
        points.push({
          node,
          cost: chained ? 1 : depth + 1,
          kind: chained ? "else if" : "if",
        })
        if (node.alternate !== null && node.alternate.type !== "IfStatement") {
          points.push({ node: node.alternate, cost: 1, kind: "else" })
        }
      },
      SwitchStatement: structure("switch"),
      ForStatement: loop,
      ForInStatement: loop,
      ForOfStatement: loop,
      WhileStatement: loop,
      DoWhileStatement: loop,
      CatchClause: structure("catch"),
      ConditionalExpression: structure("ternary"),
      BreakStatement: jump,
      ContinueStatement: jump,
      LogicalExpression(node) {
        if (
          isDecision(node) &&
          !isDecision(node.parent) &&
          nestingOf(node) !== undefined
        ) {
          logicalRuns(node, points)
        }
      },
    }
  },
})
