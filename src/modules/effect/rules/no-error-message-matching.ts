import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { memberName, staticMemberName, staticString } from "../../../lib/ast.ts"
import { isEffectSource } from "../../../lib/effect-imports.ts"
import { importsFrom } from "../../../lib/imports.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"

const STRING_MATCHERS: ReadonlySet<string> = new Set([
  "includes",
  "startsWith",
  "endsWith",
  "indexOf",
  "lastIndexOf",
  "match",
  "matchAll",
  "search",
])
const LIST_LOOKUPS: ReadonlySet<string> = new Set(["includes", "indexOf"])
const EQUALITY: ReadonlySet<string> = new Set(["===", "!==", "==", "!="])
const NORMALIZERS: ReadonlySet<string> = new Set([
  "toLowerCase",
  "toUpperCase",
  "toLocaleLowerCase",
  "toLocaleUpperCase",
  "trim",
  "trimStart",
  "trimEnd",
])

/** The outermost call of a chain of case and whitespace normalizers on `text`: `e.message.toLowerCase().trim()`. */
const normalized = (text: ESTree.Node): ESTree.Node => {
  let current = text
  for (;;) {
    const member = current.parent
    const call = member?.parent
    if (
      member?.type !== "MemberExpression" ||
      member.object !== current ||
      !NORMALIZERS.has(staticMemberName(member) ?? "") ||
      call?.type !== "CallExpression" ||
      call.callee !== member
    ) {
      return current
    }
    current = call
  }
}

const isStringOperand = (node: ESTree.Node): boolean =>
  staticString(node) !== undefined || node.type === "TemplateLiteral"

const isStringList = (node: ESTree.Node): boolean =>
  node.type === "ArrayExpression" &&
  node.elements.length > 0 &&
  node.elements.every(
    (element) => element !== null && staticString(element) !== undefined
  )

/** `text.includes(…)`, `/re/.test(text)` or `["a", "b"].includes(text)`. */
const isMatchedText = (text: ESTree.Node): boolean => {
  const { parent } = text
  if (parent?.type === "MemberExpression" && parent.object === text) {
    const call = parent.parent
    return (
      call.type === "CallExpression" &&
      call.callee === parent &&
      STRING_MATCHERS.has(staticMemberName(parent) ?? "")
    )
  }
  if (parent?.type !== "CallExpression" || parent.arguments[0] !== text) {
    return false
  }
  const method = staticMemberName(parent.callee)
  return (
    method === "test" ||
    (method !== undefined &&
      LIST_LOOKUPS.has(method) &&
      parent.callee.type === "MemberExpression" &&
      isStringList(parent.callee.object))
  )
}

const isComparedText = (text: ESTree.Node): boolean => {
  const { parent } = text
  if (parent?.type === "SwitchStatement") {
    return parent.discriminant === text
  }
  if (parent?.type !== "BinaryExpression" || !EQUALITY.has(parent.operator)) {
    return false
  }
  const other = parent.left === text ? parent.right : parent.left
  return isStringOperand(other)
}

const isClassifiedText = (text: ESTree.Node): boolean => {
  const read = normalized(text)
  return isMatchedText(read) || isComparedText(read)
}

/** `String(error)` or `` `${error}` ``: the whole error rendered as text. */
const isStringifiedError = (context: Context, node: ESTree.Node): boolean => {
  if (node.type === "TemplateLiteral") {
    return (
      node.expressions.length === 1 &&
      node.quasis.every((quasi) => quasi.value.raw === "")
    )
  }
  return (
    node.type === "CallExpression" &&
    node.arguments.length === 1 &&
    isGlobalNamed(context, node.callee, "String")
  )
}

export const noErrorMessageMatching: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow classifying errors by their message text in files that use Effect.",
    },
    schema: [],
    messages: {
      messageMatch:
        "Classify the error by its tag, a typed field or a status code, not its message text; translate a third-party error into a tagged error once, in the adapter that owns the client.",
    },
  },
  createOnce(context) {
    const reportIf = (node: ESTree.Node, matches: boolean): void => {
      if (matches) {
        context.report({ node, messageId: "messageMatch" })
      }
    }
    return {
      before: () => importsFrom(context.sourceCode.ast, isEffectSource),
      MemberExpression(node) {
        if (node.computed || memberName(node) !== "message") {
          return
        }
        reportIf(
          node,
          isClassifiedText(
            node.parent.type === "ChainExpression" ? node.parent : node
          )
        )
      },
      CallExpression(node) {
        reportIf(
          node,
          isStringifiedError(context, node) && isClassifiedText(node)
        )
      },
      TemplateLiteral(node) {
        reportIf(
          node,
          isStringifiedError(context, node) && isClassifiedText(node)
        )
      },
    }
  },
})
