import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

const isBarrel = (
  body: ReadonlyArray<ESTree.Program["body"][number]>
): boolean =>
  body.every(
    (statement) =>
      statement.type === "ImportDeclaration" ||
      statement.type === "ExportAllDeclaration" ||
      (statement.type === "ExportNamedDeclaration" &&
        statement.declaration === null)
  )

/**
 * Ships off and takes no paths: turn it on for the components folder in an
 * `overrides` entry, `{ files: ["src/components/**"], rules: { … } }`.
 */
export const componentsTsxOnly: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require every file it is enabled for to render JSX or be a re-export barrel. Turn it on for the components folder in an override, so hooks, utilities and API clients live elsewhere.",
    },
    schema: [],
    messages: {
      componentsTsxOnly:
        "Move this file out of the components folder, to `hooks/`, `utils/` or the feature's `api/` folder: the components folder holds only files that render JSX.",
    },
  },
  createOnce(context) {
    let rendersJsx = false
    const sawJsx = (): void => {
      rendersJsx = true
    }
    return {
      before() {
        rendersJsx = false
      },
      JSXElement: sawJsx,
      JSXFragment: sawJsx,
      "Program:exit"(node) {
        if (rendersJsx || isBarrel(node.body)) {
          return
        }
        context.report({ node, messageId: "componentsTsxOnly" })
      },
    }
  },
})
