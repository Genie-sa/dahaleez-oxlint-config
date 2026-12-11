import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { staticString } from "../../../lib/ast.ts"
import { effectRef, isEffectMember } from "../../../lib/effect-imports.ts"
import { constInitializer } from "../../../lib/scope.ts"

/** Matched case-insensitively against the config name; `_KEY` counts only as a suffix, so `CACHE_KEY_PREFIX` passes. */
const DEFAULT_SECRET_PATTERN =
  "SECRET|TOKEN|PASSWORD|PASSWD|PASSPHRASE|PRIVATE_KEY|API_KEY|APIKEY|CREDENTIAL|DSN|DATABASE_URL|CONNECTION_STRING|COOKIE_KEY|ENCRYPTION_KEY|SIGNING_KEY|_KEY$"

const PLAIN_CONSTRUCTORS = new Set(["String", "NonEmptyString", "URL"])
// why: both decode to `Redacted`: `Config.Redacted` is `schema(Schema.Redacted(…))`; `RedactedFromValue` wraps a value.
const REDACTED_CODECS = new Set(["Redacted", "RedactedFromValue"])

const patternOption = (options: ReadonlyArray<unknown>): string => {
  const [first] = options
  return typeof first === "object" &&
    first !== null &&
    "pattern" in first &&
    typeof first.pattern === "string"
    ? first.pattern
    : DEFAULT_SECRET_PATTERN
}

export const requireRedactedSecretConfig: Rule = defineRule({
  meta: {
    type: "problem",
    hasSuggestions: true,
    docs: {
      description:
        "Require `Config.Redacted` (or a `Schema.Redacted` codec) for config keys whose name marks a secret.",
    },
    schema: [
      {
        type: "object",
        properties: {
          pattern: {
            type: "string",
            description:
              "Regular expression source, matched case-insensitively against the config name, that marks a secret.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      plainSecret:
        '`{{name}}` looks like a secret; read it with `Config.Redacted("{{name}}")` and unwrap with `Redacted.value` only where the final I/O happens.',
      useRedacted: "Read it with `Config.Redacted`.",
    },
  },
  createOnce(context) {
    let source = DEFAULT_SECRET_PATTERN
    let secretPattern = new RegExp(source, "iu")
    const isRedactedCodec = (codec: ESTree.Node): boolean => {
      const resolved =
        codec.type === "Identifier"
          ? (constInitializer(context, codec) ?? codec)
          : codec
      return (
        resolved.type === "CallExpression" &&
        isEffectMember(context, resolved.callee, "Schema", REDACTED_CODECS)
      )
    }
    const plainReadName = (call: ESTree.CallExpression): string | undefined => {
      const constructor = effectRef(context, call.callee)
      if (constructor?.module !== "Config") {
        return undefined
      }
      const [first, second] = call.arguments
      if (PLAIN_CONSTRUCTORS.has(constructor.member)) {
        return first === undefined ? undefined : staticString(first)
      }
      if (
        constructor.member !== "schema" ||
        first === undefined ||
        second === undefined ||
        isRedactedCodec(first)
      ) {
        return undefined
      }
      return staticString(second)
    }
    return {
      before() {
        const configured = patternOption(context.options)
        if (configured !== source) {
          source = configured
          secretPattern = new RegExp(source, "iu")
        }
        return context.sourceCode.text.includes("Config")
      },
      CallExpression(node) {
        const name = plainReadName(node)
        if (name === undefined || !secretPattern.test(name)) {
          return
        }
        const { callee } = node
        // why: `Config.Redacted` reads a plain string, so only `Config.String` converts without a type change or a dropped check.
        const constructor =
          callee.type === "MemberExpression" &&
          !callee.computed &&
          effectRef(context, callee)?.member === "String"
            ? callee.property
            : undefined
        context.report({
          node,
          messageId: "plainSecret",
          data: { name },
          suggest:
            constructor === undefined
              ? []
              : [
                  {
                    messageId: "useRedacted",
                    fix: (fixer) => fixer.replaceText(constructor, "Redacted"),
                  },
                ],
        })
      },
    }
  },
})
