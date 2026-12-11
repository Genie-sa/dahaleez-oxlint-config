import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { ancestors } from "../../../lib/ast.ts"
import {
  attributeName,
  CLASS_ATTRIBUTE,
  CLASS_BINDING,
  isClassBuilderCall,
} from "../internal/classes.ts"

/** Physical utilities that take a value: `ml-2`, `left-1/2`. */
const SIDED: ReadonlyMap<string, string> = new Map([
  ["scroll-ml", "scroll-ms"],
  ["scroll-mr", "scroll-me"],
  ["scroll-pl", "scroll-ps"],
  ["scroll-pr", "scroll-pe"],
  ["ml", "ms"],
  ["mr", "me"],
  ["pl", "ps"],
  ["pr", "pe"],
  ["left", "start"],
  ["right", "end"],
])

/** Physical utilities whose value is optional: `border-l`, `rounded-tr-lg`. */
const CORNERED: ReadonlyMap<string, string> = new Map([
  ["border-l", "border-s"],
  ["border-r", "border-e"],
  ["rounded-tl", "rounded-ss"],
  ["rounded-tr", "rounded-se"],
  ["rounded-bl", "rounded-es"],
  ["rounded-br", "rounded-ee"],
  ["rounded-l", "rounded-s"],
  ["rounded-r", "rounded-e"],
])

/** Physical utilities that take no value. */
const WHOLE: ReadonlyMap<string, string> = new Map([
  ["text-left", "text-start"],
  ["text-right", "text-end"],
  ["float-left", "float-start"],
  ["float-right", "float-end"],
  ["clear-left", "clear-start"],
  ["clear-right", "clear-end"],
])

const alternatives = [
  ...SIDED.keys(),
  ...CORNERED.keys(),
  ...WHOLE.keys(),
].join("|")

/** One class token, seen through variant prefixes and the `!` and `-` modifiers. */
const PHYSICAL_TOKEN = new RegExp(
  String.raw`^(?<prefix>(?:[^\s:]+:)*!?-?)(?<utility>${alternatives})(?<value>-[^\s!]+)?(?<important>!?)$`,
  "u"
)

/** Quick file gate: some physical utility appears anywhere in the text. */
const PHYSICAL_ANYWHERE = new RegExp(
  String.raw`(?<!\w)(?:${alternatives})(?!\w)`,
  "u"
)

const logicalTwin = (token: string): string | undefined => {
  const groups = PHYSICAL_TOKEN.exec(token)?.groups
  if (groups === undefined) {
    return undefined
  }
  const { prefix = "", utility = "", value, important = "" } = groups
  const twin =
    value === undefined
      ? (CORNERED.get(utility) ?? WHOLE.get(utility))
      : (SIDED.get(utility) ?? CORNERED.get(utility))
  return twin === undefined
    ? undefined
    : `${prefix}${twin}${value ?? ""}${important}`
}

interface Rewrite {
  readonly text: string
  readonly replacements: ReadonlyArray<readonly [string, string]>
}

const rewrite = (classes: string): Rewrite => {
  const replacements: Array<readonly [string, string]> = []
  const text = classes.replaceAll(/[^\s]+/gu, (token) => {
    const twin = logicalTwin(token)
    if (twin === undefined) {
      return token
    }
    replacements.push([token, twin])
    return twin
  })
  return { text, replacements }
}

/**
 * Whether a string sits where a class value is expected: a class prop, a
 * class builder call (`cn`, clsx, cva, …) or a binding named after classes.
 * `right-hand` and `left-over` are utilities there and English anywhere else.
 */
const inClassValue = (context: Context, node: ESTree.Node): boolean => {
  for (const ancestor of ancestors(node)) {
    if (ancestor.type === "JSXAttribute") {
      return CLASS_ATTRIBUTE.test(attributeName(ancestor))
    }
    if (ancestor.type === "VariableDeclarator") {
      return (
        ancestor.id.type === "Identifier" &&
        CLASS_BINDING.test(ancestor.id.name)
      )
    }
    if (
      ancestor.type === "CallExpression" &&
      isClassBuilderCall(context, ancestor)
    ) {
      return true
    }
  }
  return false
}

const describe = (
  replacements: ReadonlyArray<readonly [string, string]>
): string =>
  replacements
    .map(([physical, logical]) => `\`${physical}\` → \`${logical}\``)
    .join(", ")

export const useLogicalClasses: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require a logical Tailwind utility over its physical left/right twin in class values, so a right-to-left layout mirrors.",
    },
    fixable: "code",
    schema: [],
    messages: {
      useLogical:
        "Use the logical utilities so the layout mirrors in right-to-left locales: {{replacements}}.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return PHYSICAL_ANYWHERE.test(context.sourceCode.text)
      },
      Literal(node) {
        if (typeof node.value !== "string" || !inClassValue(context, node)) {
          return
        }
        const raw = context.sourceCode.getText(node)
        const quote = raw.slice(0, 1)
        const inner = raw.slice(1, -1)
        const { text, replacements } = rewrite(inner)
        if (replacements.length === 0) {
          return
        }
        context.report({
          node,
          messageId: "useLogical",
          data: { replacements: describe(replacements) },
          fix: (fixer) => fixer.replaceText(node, `${quote}${text}${quote}`),
        })
      },
      TemplateElement(node) {
        const { replacements } = rewrite(node.value.raw)
        if (replacements.length > 0 && inClassValue(context, node)) {
          context.report({
            node,
            messageId: "useLogical",
            data: { replacements: describe(replacements) },
          })
        }
      },
    }
  },
})
