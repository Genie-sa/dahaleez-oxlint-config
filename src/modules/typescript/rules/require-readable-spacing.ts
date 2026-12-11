import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { isFunctionNode } from "../../../lib/ast.ts"
import { isPlainObject } from "../../../lib/decode.ts"

const CONTROL_FLOW: ReadonlySet<ESTree.Node["type"]> = new Set([
  "IfStatement",
  "SwitchStatement",
  "TryStatement",
  "ForStatement",
  "ForInStatement",
  "ForOfStatement",
  "WhileStatement",
  "DoWhileStatement",
])

const declarationOf = (node: ESTree.Node): ESTree.Node =>
  node.type === "ExportNamedDeclaration" ||
  node.type === "ExportDefaultDeclaration"
    ? (node.declaration ?? node)
    : node

const separateDefinition = (node: ESTree.Node): boolean => {
  const declaration = declarationOf(node)
  switch (declaration.type) {
    case "FunctionDeclaration":
    case "ClassDeclaration":
    case "TSInterfaceDeclaration":
    case "TSEnumDeclaration":
      return true
    case "VariableDeclaration":
      return declaration.declarations.some(
        ({ init }) =>
          isFunctionNode(init) &&
          (node.type === "ExportNamedDeclaration" ||
            init.body?.type === "BlockStatement")
      )
    case "TSTypeAliasDeclaration":
      return declaration.loc.start.line !== declaration.loc.end.line
    default:
      return false
  }
}

const needsGap = (
  previous: ESTree.Node,
  next: ESTree.Node,
  topLevel: boolean
): boolean => {
  if (previous.type === "ImportDeclaration") {
    return next.type !== "ImportDeclaration"
  }
  if (topLevel) {
    if (declarationOf(previous).type === "TSDeclareFunction") {
      return false
    }
    if (separateDefinition(previous) || separateDefinition(next)) {
      return true
    }
  }
  return (
    CONTROL_FLOW.has(previous.type) ||
    CONTROL_FLOW.has(next.type) ||
    next.type === "ReturnStatement" ||
    next.type === "ThrowStatement"
  )
}

/** Keep trailing comments on the previous statement and leading comments, including directives, on the next. */
const insertionPoint = (
  context: Context,
  previous: ESTree.Node,
  next: ESTree.Node
): number | undefined => {
  let end = previous.loc.end.line
  let offset = previous.range[1]
  for (const comment of context.sourceCode.getCommentsBefore(next)) {
    if (comment.loc.start.line > end + 1) {
      return undefined
    }
    if (comment.loc.start.line === end && end === previous.loc.end.line) {
      offset = comment.range[1]
    }
    end = comment.loc.end.line
  }
  return next.loc.start.line === end + 1 ? offset : undefined
}

export const requireReadableSpacing: Rule = defineRule({
  meta: {
    type: "layout",
    docs: {
      description:
        "Require a blank line after imports, around top-level definitions and control flow, and before a return or throw that follows other statements.",
    },
    schema: [
      {
        type: "object",
        properties: {
          scope: {
            type: "string",
            enum: ["all", "top-level"],
            default: "all",
            description:
              "Check nested statement blocks too, or only the module body.",
          },
        },
        additionalProperties: false,
      },
    ],
    fixable: "whitespace",
    messages: {
      spacing: "Insert a blank line here to separate these statements.",
    },
  },
  createOnce(context) {
    let newline = "\n"
    let topLevelOnly = false

    const check = (node: ESTree.Program | ESTree.BlockStatement): void => {
      if (topLevelOnly && node.type !== "Program") {
        return
      }
      const { body } = node
      for (let index = 1; index < body.length; index++) {
        const previous = body[index - 1]
        const next = body[index]
        if (
          previous === undefined ||
          next === undefined ||
          previous.loc.end.line === next.loc.start.line ||
          !needsGap(previous, next, node.type === "Program")
        ) {
          continue
        }
        const offset = insertionPoint(context, previous, next)
        if (offset !== undefined) {
          context.report({
            node: next,
            messageId: "spacing",
            fix: (fixer) =>
              fixer.insertTextAfterRange([offset, offset], newline),
          })
        }
      }
    }

    return {
      before() {
        const [options] = context.options
        topLevelOnly =
          isPlainObject(options) &&
          "scope" in options &&
          options["scope"] === "top-level"
        newline = context.sourceCode.text.includes("\r\n") ? "\r\n" : "\n"
      },
      Program: check,
      BlockStatement: check,
    }
  },
})
