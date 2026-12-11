import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  isFunctionNode,
  propertyNamed,
  returnedExpression,
  staticMemberName,
  unwrapChain,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { importedMember, importOf } from "../../../lib/imports.ts"
import { stringListOption } from "../../../lib/options.ts"
import { textStrings } from "../internal/text.ts"

const TOAST_SOURCES: ReadonlySet<string> = new Set([
  "sonner",
  "react-hot-toast",
  "react-toastify",
])

/** Libraries whose default export is the toast function itself. */
const DEFAULT_TOAST_SOURCES: ReadonlySet<string> = new Set(["react-hot-toast"])

const MESSAGE_METHODS: ReadonlySet<string> = new Set([
  "success",
  "error",
  "info",
  "warning",
  "warn",
  "loading",
  "message",
])

const PROMISE_MESSAGES: ReadonlyArray<string> = [
  "loading",
  "pending",
  "success",
  "error",
]

/** Option properties that render as toast text: sonner's `description` and its `action` / `cancel` button labels. */
const OPTION_TEXT: ReadonlyArray<string> = ["description"]
const OPTION_BUTTONS: ReadonlyArray<string> = ["action", "cancel"]

const isToast = (
  context: Context,
  node: ESTree.Node,
  callees: ReadonlySet<string>
): boolean => {
  const unwrapped = unwrapChain(node)
  if (unwrapped.type !== "Identifier") {
    return importedMember(context, unwrapped, TOAST_SOURCES) === "toast"
  }
  const binding = importOf(context, unwrapped)
  if (
    binding === undefined ||
    binding.typeOnly ||
    !TOAST_SOURCES.has(binding.source)
  ) {
    return binding === undefined && callees.has(unwrapped.name)
  }
  return (
    binding.imported === "toast" ||
    (binding.imported === "default" &&
      DEFAULT_TOAST_SOURCES.has(binding.source))
  )
}

/** The strings a message argument renders: the value itself, or what a function returns (`(data) => \`Saved ${data.name}\``). */
const messageStrings = (
  node: ESTree.Node | undefined
): ReadonlyArray<ESTree.Node> => {
  if (node === undefined || node.type === "SpreadElement") {
    return []
  }
  const unwrapped = unwrapExpression(node)
  if (isFunctionNode(unwrapped)) {
    const returned = returnedExpression(unwrapped)
    return returned === undefined ? [] : textStrings(returned)
  }
  return textStrings(unwrapped)
}

const objectOf = (
  node: ESTree.Node | undefined
): ESTree.ObjectExpression | undefined => {
  if (node === undefined || node.type === "SpreadElement") {
    return undefined
  }
  const unwrapped = unwrapExpression(node)
  return unwrapped.type === "ObjectExpression" ? unwrapped : undefined
}

const optionStrings = (
  node: ESTree.Node | undefined
): ReadonlyArray<ESTree.Node> => {
  const options = objectOf(node)
  return [
    ...OPTION_TEXT.flatMap((name) =>
      messageStrings(propertyNamed(options, name)?.value)
    ),
    ...OPTION_BUTTONS.flatMap((name) =>
      messageStrings(
        propertyNamed(objectOf(propertyNamed(options, name)?.value), "label")
          ?.value
      )
    ),
  ]
}

const toastStrings = (
  context: Context,
  call: ESTree.CallExpression,
  callees: ReadonlySet<string>
): ReadonlyArray<ESTree.Node> => {
  const [message, options] = call.arguments
  if (isToast(context, call.callee, callees)) {
    return [...messageStrings(message), ...optionStrings(options)]
  }
  const callee = unwrapChain(call.callee)
  if (
    callee.type !== "MemberExpression" ||
    !isToast(context, callee.object, callees)
  ) {
    return []
  }
  const method = staticMemberName(callee)
  if (method === "promise") {
    const messages = objectOf(options)
    return PROMISE_MESSAGES.flatMap((name) =>
      messageStrings(propertyNamed(messages, name)?.value)
    )
  }
  return method !== undefined && MESSAGE_METHODS.has(method)
    ? [...messageStrings(message), ...optionStrings(options)]
    : []
}

export const noBareToast: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow literal text in a toast: the message, a `description`, an action label or a `toast.promise` message, for `toast` from sonner, react-hot-toast and react-toastify and any configured callee.",
    },
    schema: [
      {
        type: "object",
        properties: {
          callees: {
            type: "array",
            items: { type: "string" },
            uniqueItems: true,
            description:
              "Further toast functions, by local name: a project wrapper such as `notify`, called as `notify(…)` or `notify.error(…)`.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      bareToast:
        'Pass this toast a translation, `toast.success(t("todo.saved"))`, and add the key to every locale.',
    },
  },
  createOnce(context) {
    let callees: ReadonlySet<string> = new Set()
    return {
      before() {
        callees = new Set(stringListOption(context, "callees") ?? [])
        const { text } = context.sourceCode
        return (
          text.includes("toast") ||
          [...callees].some((callee) => text.includes(callee))
        )
      },
      CallExpression(node) {
        for (const text of toastStrings(context, node, callees)) {
          context.report({ node: text, messageId: "bareToast" })
        }
      },
    }
  },
})
