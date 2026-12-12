import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { unwrapExpression } from "../../../lib/ast.ts"
import { resolveConst } from "../../effect/internal/bindings.ts"
import { uiRef } from "../internal/component.ts"

const kinds = new Map([
  ["Story", "Story"],
  ["Scene", "Scene"],
  ["HtmlScene", "Scene"],
  ["Play", "Play"],
  ["HtmlPlay", "Play"],
])

export const nameTestHarnessesByKind: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Name a yielded Effect UI harness `story`, `scene` or `play`, or end the name with its kind as in `guestScene`.",
    },
    schema: [],
    messages: {
      harness:
        "Name this {{kind}} harness `{{name}}` or use a descriptive prefix as in `guest{{kind}}`.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("effect/ui"),
      VariableDeclarator({ id, init }) {
        if (init === null || id.type !== "Identifier") {
          return
        }
        const value = unwrapExpression(init)
        if (
          value.type !== "YieldExpression" ||
          !value.delegate ||
          value.argument === null
        ) {
          return
        }
        const call = resolveConst(context, value.argument)
        if (call.type !== "CallExpression") {
          return
        }
        const ref = uiRef(context, call.callee)
        const kind = ref?.member === "make" ? kinds.get(ref.module) : undefined
        if (
          kind === undefined ||
          id.name === kind.toLowerCase() ||
          (id.name.length > kind.length && id.name.endsWith(kind))
        ) {
          return
        }
        context.report({
          node: id,
          messageId: "harness",
          data: { kind, name: kind.toLowerCase() },
        })
      },
    }
  },
})
