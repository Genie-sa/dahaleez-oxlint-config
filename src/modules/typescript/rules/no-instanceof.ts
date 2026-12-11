import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { unwrapChain } from "../../../lib/ast.ts"
import { isUnshadowedGlobal } from "../../../lib/scope.ts"

/** Globals `unicorn/no-instanceof-builtins` and `unicorn/no-instanceof-array` already report. */
const UNICORN_BUILTINS: ReadonlySet<string> = new Set([
  "Array",
  "String",
  "Number",
  "Boolean",
  "BigInt",
  "Symbol",
])

const isErrorClassName = (name: string | undefined): boolean =>
  name !== undefined && (name.endsWith("Error") || name.endsWith("Exception"))

export const noInstanceof: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `instanceof` outside error classes, since it fails across realms and duplicated package copies.",
    },
    schema: [],
    messages: {
      instanceof:
        'Narrow on a discriminant field (`value._tag === "User"`) or a type guard instead of `instanceof`, which fails across realms and when a package is installed twice. Only a class named directly, ending in `Error` or `Exception`, may be checked with `instanceof`.',
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("instanceof")
      },
      BinaryExpression(node) {
        if (node.operator !== "instanceof") {
          return
        }
        const right = unwrapChain(node.right)
        if (right.type === "Identifier" && isErrorClassName(right.name)) {
          return
        }
        if (
          right.type === "Identifier" &&
          UNICORN_BUILTINS.has(right.name) &&
          isUnshadowedGlobal(context, right)
        ) {
          return
        }
        context.report({ node, messageId: "instanceof" })
      },
    }
  },
})
