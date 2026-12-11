import { defineRule } from "@oxlint/plugins"
import type { Rule } from "@oxlint/plugins"

export const typedUninitializedLet: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require a type annotation on a `let` declared without an initializer, which TypeScript otherwise types from every later assignment.",
    },
    schema: [],
    messages: {
      untypedLet:
        "Annotate `{{name}}` (`let {{name}}: Type`), or initialize it where it is declared: without either, its type is whatever the assignments below happen to widen to.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("let")
      },
      VariableDeclaration(node) {
        const { parent } = node
        if (
          node.kind !== "let" ||
          node.declare === true ||
          ((parent.type === "ForOfStatement" ||
            parent.type === "ForInStatement") &&
            parent.left === node)
        ) {
          return
        }
        for (const declarator of node.declarations) {
          const { id } = declarator
          if (
            declarator.init === null &&
            id.type === "Identifier" &&
            (id.typeAnnotation ?? null) === null
          ) {
            context.report({
              node: declarator,
              messageId: "untypedLet",
              data: { name: id.name },
            })
          }
        }
      },
    }
  },
})
