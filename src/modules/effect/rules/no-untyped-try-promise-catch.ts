import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { isFunctionNode, propertyNamed } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { resolveConst } from "../internal/bindings.ts"

const TRY_CONSTRUCTORS: ReadonlySet<string> = new Set(["try", "tryPromise"])

/** A thunk, or an options literal with no `catch` and no spread that could supply one. */
const lacksCatch = (argument: ESTree.Node): boolean =>
  isFunctionNode(argument) ||
  (argument.type === "ObjectExpression" &&
    argument.properties.every((property) => property.type === "Property") &&
    propertyNamed(argument, "catch") === undefined)

export const noUntypedTryPromiseCatch: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require `Effect.try` and `Effect.tryPromise` to map the thrown value with a `catch`.",
    },
    schema: [],
    messages: {
      noUntypedTryPromiseCatch:
        "Map the thrown or rejected value to a domain error: `catch: (cause) => new XError({ cause })`. Without `catch` the failure is a generic `Cause.UnknownError`.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const [argument] = node.arguments
        if (
          argument !== undefined &&
          isEffectMember(context, node.callee, "Effect", TRY_CONSTRUCTORS) &&
          lacksCatch(resolveConst(context, argument))
        ) {
          context.report({ node, messageId: "noUntypedTryPromiseCatch" })
        }
      },
    }
  },
})
