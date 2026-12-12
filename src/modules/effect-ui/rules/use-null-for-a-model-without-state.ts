import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

import { propertyNamed } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { resolveConst } from "../../effect/internal/bindings.ts"
import { isDefinition } from "../internal/component.ts"

export const useNullForAModelWithoutState: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require `Schema.Null` for stateless Effect UI models declared with an empty `Schema.Struct({})`.",
    },
    schema: [],
    messages: {
      emptyModel:
        "Use `Schema.Null` and return `null` from `init`. An empty struct accepts unrelated non-null values.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("effect/ui"),
      CallExpression(node) {
        const [options] = node.arguments
        if (options === undefined || !isDefinition(context, node)) {
          return
        }
        const model = propertyNamed(resolveConst(context, options), "model")
        if (model === undefined) {
          return
        }
        const schema = resolveConst(context, model.value)
        if (schema.type !== "CallExpression" || schema.arguments.length !== 1) {
          return
        }
        const ref = effectRef(context, schema.callee)
        const [fields] = schema.arguments
        if (
          ref?.module !== "Schema" ||
          ref.member !== "Struct" ||
          fields === undefined
        ) {
          return
        }
        const shape = resolveConst(context, fields)
        if (
          shape.type === "ObjectExpression" &&
          shape.properties.length === 0
        ) {
          context.report({ node: model.value, messageId: "emptyModel" })
        }
      },
    }
  },
})
