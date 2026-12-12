import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { isPlainObject } from "../../../lib/decode.ts"
import { numberValue, testOptions } from "../internal/test-options.ts"

export const noFlakeMaskingTimeout: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Flag explicit Vitest timeout overrides in tests, hooks and configuration, including computed deadlines.",
    },
    schema: [
      {
        type: "object",
        properties: {
          coveredAboveMs: {
            type: "integer",
            minimum: 1,
            description:
              "Skip known values above this limit when no-flake-masking already reports them.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      override:
        "Remove the timeout override and wait for the operation to finish. If this test needs its own deadline, document why.",
    },
  },
  create(context) {
    const [option] = context.options
    const coveredAbove =
      isPlainObject(option) &&
      "coveredAboveMs" in option &&
      typeof option["coveredAboveMs"] === "number"
        ? option["coveredAboveMs"]
        : undefined
    return testOptions(context, (node, kind) => {
      if (kind !== "timeout") {
        return
      }
      const ms = numberValue(context, node)
      if (
        coveredAbove === undefined ||
        ms === undefined ||
        ms <= coveredAbove
      ) {
        context.report({ node, messageId: "override" })
      }
    })
  },
})
