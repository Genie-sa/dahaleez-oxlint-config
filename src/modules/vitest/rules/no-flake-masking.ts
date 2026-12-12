import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { isPlainObject } from "../../../lib/decode.ts"
import { numberValue, testOptions } from "../internal/test-options.ts"
import { localValue } from "../internal/vitest-api.ts"
import { DEFAULT_MAX_TIMEOUT_MS } from "../manifest.ts"

const enablesRetry = (context: Context, node: ESTree.Node): boolean => {
  const value = localValue(context, node)
  const choices =
    value.type === "ConditionalExpression"
      ? [value.consequent, value.alternate]
      : [value]
  return choices.some((choice) => (numberValue(context, choice) ?? 0) > 0)
}

const timeoutLimit = (option: unknown): number =>
  isPlainObject(option) &&
  "maxTimeoutMs" in option &&
  typeof option.maxTimeoutMs === "number"
    ? option.maxTimeoutMs
    : DEFAULT_MAX_TIMEOUT_MS

export const noFlakeMasking: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow positive Vitest retry counts, Effect Vitest `flakyTest` and test or hook timeouts above the configured limit (10,000 ms by default).",
    },
    schema: [
      {
        type: "object",
        properties: {
          maxTimeoutMs: {
            type: "integer",
            minimum: 1,
            default: DEFAULT_MAX_TIMEOUT_MS,
            description:
              "Largest allowed test or hook timeout in milliseconds.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      retry:
        "Remove the retry and synchronize the test with the operation that must finish. A passing retry hides the original failure.",
      timeout:
        "Keep the timeout at or below {{max}} ms and wait for an explicit completion signal or advance fake time.",
    },
  },
  create(context) {
    const max = timeoutLimit(context.options[0])
    return testOptions(context, (node, kind) => {
      if (kind !== "timeout") {
        if (kind === "flakyTest" || enablesRetry(context, node)) {
          context.report({ node, messageId: "retry" })
        }
        return
      }
      const ms = numberValue(context, node)
      if (ms !== undefined && ms > max) {
        context.report({
          node,
          messageId: "timeout",
          data: { max: String(max) },
        })
      }
    })
  },
})
