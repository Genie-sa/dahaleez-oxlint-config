import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import {
  findInSubtree,
  isFunctionNode,
  staticMemberName,
  staticString,
  unwrapExpression,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { constValue, isReassigned, variableOf } from "../../../lib/scope.ts"
import {
  attributeString,
  effectiveAttribute,
  identifierTag,
  mayHaveAttribute,
} from "../internal/jsx.ts"

const TEXT_INPUTS: ReadonlySet<string> = new Set([
  "",
  "text",
  "password",
  "email",
  "search",
  "tel",
  "url",
  "number",
])

const KEY_PROPERTIES: ReadonlySet<string> = new Set(["key", "code"])

/** Reading any of these on the event counts as handling composition; Ctrl/Cmd+Enter never fires mid-composition. */
const GUARD_PROPERTIES: ReadonlySet<string> = new Set([
  "isComposing",
  "keyCode",
  "which",
  "ctrlKey",
  "metaKey",
])

const EQUALITY: ReadonlySet<string> = new Set(["===", "==", "!==", "!="])

const isEditableTextControl = (
  context: Context,
  opening: ESTree.JSXOpeningElement
): boolean => {
  const tag = identifierTag(opening)
  if (
    (tag !== "input" && tag !== "textarea") ||
    mayHaveAttribute(opening, ["disabled"]) ||
    mayHaveAttribute(opening, ["readOnly", "readonly"])
  ) {
    return false
  }
  if (tag === "textarea") {
    return true
  }
  const type = attributeString(context, opening, ["type"])?.toLowerCase()
  return type !== undefined && TEXT_INPUTS.has(type)
}

type IsEvent = (node: ESTree.Node) => boolean

/** `event.property` or `event.nativeEvent.property`. */
const isEventMember = (
  node: ESTree.Node,
  isEvent: IsEvent,
  properties: ReadonlySet<string>
): boolean => {
  const value = unwrapExpression(node)
  if (value.type !== "MemberExpression") {
    return false
  }
  const property = staticMemberName(value)
  if (property === undefined || !properties.has(property)) {
    return false
  }
  const object = unwrapExpression(value.object)
  return (
    isEvent(object) ||
    (object.type === "MemberExpression" &&
      staticMemberName(object) === "nativeEvent" &&
      isEvent(unwrapExpression(object.object)))
  )
}

const isEnterLiteral = (node: ESTree.Node): boolean =>
  staticString(node) === "Enter"

/** `event.key === "Enter"`, its negation, or `case "Enter":` in a `switch (event.key)`. */
const isEnterCheck = (node: ESTree.Node, isEvent: IsEvent): boolean => {
  if (node.type === "BinaryExpression" && EQUALITY.has(node.operator)) {
    return (
      (isEventMember(node.left, isEvent, KEY_PROPERTIES) &&
        isEnterLiteral(node.right)) ||
      (isEventMember(node.right, isEvent, KEY_PROPERTIES) &&
        isEnterLiteral(node.left))
    )
  }
  return (
    node.type === "SwitchCase" &&
    node.test !== null &&
    isEnterLiteral(node.test) &&
    node.parent.type === "SwitchStatement" &&
    isEventMember(node.parent.discriminant, isEvent, KEY_PROPERTIES)
  )
}

/** The function an `onKeyDown` holds, inline or as a same-file `const`. */
const handlerOf = (
  context: Context,
  attribute: ESTree.JSXAttributeItem | undefined
): FunctionNode | undefined => {
  if (
    attribute?.type !== "JSXAttribute" ||
    attribute.value?.type !== "JSXExpressionContainer"
  ) {
    return undefined
  }
  const { expression } = attribute.value
  if (expression.type === "JSXEmptyExpression") {
    return undefined
  }
  const handler = unwrapExpression(
    constValue(context, unwrapExpression(expression))
  )
  return isFunctionNode(handler) ? handler : undefined
}

const eventVariable = (
  context: Context,
  handler: FunctionNode
): Variable | undefined => {
  const [event] = handler.params
  if (event?.type !== "Identifier") {
    return undefined
  }
  const variable = context.sourceCode
    .getDeclaredVariables(handler)
    .find((candidate) => candidate.name === event.name)
  return variable === undefined || isReassigned(variable) ? undefined : variable
}

export const requireImeSafeEnterHandler: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require an `onKeyDown` handler on a text `<input>` or `<textarea>` that acts on Enter to check IME composition first. Enter also confirms Japanese, Chinese and Korean composition, so an unguarded handler submits or clears half-typed text.",
    },
    schema: [],
    messages: {
      composition:
        "Enter also confirms IME composition. Return early while `event.nativeEvent.isComposing` is true (and on `keyCode === 229` for Safari) before acting on Enter, so composing text is not submitted or cleared.",
    },
  },
  createOnce(context) {
    const reported = new Set<ESTree.Node>()
    return {
      before() {
        reported.clear()
        return context.sourceCode.text.includes("Enter")
      },
      JSXOpeningElement(node) {
        if (
          !isEditableTextControl(context, node) ||
          effectiveAttribute(node, [
            "onCompositionStart",
            "onCompositionEnd",
          ]) !== undefined
        ) {
          return
        }
        const handler = handlerOf(
          context,
          effectiveAttribute(node, ["onKeyDown"])
        )
        const body = handler?.body
        const event =
          handler === undefined ? undefined : eventVariable(context, handler)
        if (body === null || body === undefined || event === undefined) {
          return
        }
        const isEvent: IsEvent = (candidate) =>
          candidate.type === "Identifier" &&
          variableOf(context, candidate) === event
        const guarded = findInSubtree(
          body,
          (candidate) => isEventMember(candidate, isEvent, GUARD_PROPERTIES),
          { enterFunctions: false }
        )
        const enter = findInSubtree(
          body,
          (candidate) => isEnterCheck(candidate, isEvent),
          {
            enterFunctions: false,
          }
        )
        if (
          guarded !== undefined ||
          enter === undefined ||
          reported.has(enter)
        ) {
          return
        }
        reported.add(enter)
        context.report({ node: enter, messageId: "composition" })
      },
    }
  },
})
