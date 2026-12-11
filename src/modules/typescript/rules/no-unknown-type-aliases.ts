import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import {
  collectFileTypes,
  isUnknownKeyword,
  someResolved,
} from "../../../lib/type-syntax.ts"
import { hasFlag, typedVerdicts } from "../internal/typed.ts"

export const noUnknownTypeAliases: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow a type alias that resolves to `unknown` (`type Payload = unknown`, `string | unknown`, `Identity<unknown>`), which hides `unknown` behind a name.",
    },
    schema: [],
    messages: {
      unknownAlias:
        "Decode the value into a named schema at the I/O boundary and alias that type: `{{alias}}` resolves to `unknown`, and the name hides it. Keep any `unknown` that remains spelled `unknown`.",
    },
  },
  createOnce(context) {
    const aliases: Array<ESTree.TSTypeAliasDeclaration> = []
    return {
      before() {
        aliases.length = 0
      },
      TSTypeAliasDeclaration(node) {
        aliases.push(node)
      },
      "Program:exit"(program) {
        const typed = typedVerdicts(context, aliases, (file, nodes) =>
          file
            .typesOf(nodes.map(({ id }) => id))
            .map((type) =>
              type === undefined ? undefined : hasFlag(type, file.flags.Unknown)
            )
        )
        const types = collectFileTypes(program)
        for (const [index, alias] of aliases.entries()) {
          if (
            typed?.[index] ??
            someResolved(alias.typeAnnotation, types, isUnknownKeyword)
          ) {
            context.report({
              node: alias.id,
              messageId: "unknownAlias",
              data: { alias: alias.id.name },
            })
          }
        }
      },
    }
  },
})
