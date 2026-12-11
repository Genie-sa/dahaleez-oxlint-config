import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { keyName, unwrapExpression } from "../../../lib/ast.ts"
import { variableOf } from "../../../lib/scope.ts"
import {
  mutationOptionObject,
  queryOptionObjects,
} from "../internal/tanstack.ts"

const CALLBACKS: ReadonlySet<string> = new Set([
  "onSuccess",
  "onError",
  "onSettled",
])

const GUARDED: ReadonlySet<string> = new Set([
  "onMutate",
  ...CALLBACKS,
  "mutationFn",
  "queryFn",
  "queryKey",
])

/** The keys a spread of `rest` cannot carry, because `const { onSuccess, ...rest } = config` took them out. */
const keysTakenOut = (
  context: Context,
  spread: ESTree.SpreadElement
): ReadonlySet<string> => {
  const argument = unwrapExpression(spread.argument)
  if (argument.type !== "Identifier") {
    return new Set()
  }
  const [definition] = variableOf(context, argument)?.defs ?? []
  const rest = definition?.name.parent
  const pattern = rest?.type === "RestElement" ? rest.parent : undefined
  if (pattern?.type !== "ObjectPattern") {
    return new Set()
  }
  return new Set(
    pattern.properties.flatMap((property) => {
      const name =
        property.type === "Property"
          ? keyName(property.key, property.computed)
          : undefined
      return name === undefined ? [] : [name]
    })
  )
}

export const noOverriddenCallbacks: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow a spread after `onMutate`, `onSuccess`, `onError`, `onSettled`, `mutationFn`, `queryFn` or `queryKey` in query or mutation options, where it silently replaces them.",
    },
    schema: [],
    messages: {
      spreadOverrides:
        "Move this spread above {{keys}}: a spread replaces every key it shares with the properties written before it.",
      spreadOverridesCallback:
        "Move this spread above {{keys}}: a spread replaces every key it shares with the properties written before it. To keep the caller's `{{callback}}` too, take it out (`const { {{callback}}, ...rest } = config`) and call it from yours.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("...")
      },
      CallExpression(node) {
        const mutation = mutationOptionObject(context, node)
        const objects =
          mutation === undefined
            ? queryOptionObjects(context, node, { factories: true })
            : [mutation]
        for (const options of objects) {
          const written: Array<string> = []
          for (const property of options.properties) {
            if (property.type === "Property") {
              const name = keyName(property.key, property.computed)
              if (name !== undefined && GUARDED.has(name)) {
                written.push(name)
              }
              continue
            }
            const takenOut = keysTakenOut(context, property)
            const replaced = written.filter((name) => !takenOut.has(name))
            if (replaced.length === 0) {
              continue
            }
            const keys = replaced.map((name) => `\`${name}\``).join(", ")
            const callback = replaced.find((name) => CALLBACKS.has(name))
            context.report(
              callback === undefined
                ? {
                    node: property,
                    messageId: "spreadOverrides",
                    data: { keys },
                  }
                : {
                    node: property,
                    messageId: "spreadOverridesCallback",
                    data: { keys, callback },
                  }
            )
          }
        }
      },
    }
  },
})
