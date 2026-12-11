import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { importedName } from "../../../lib/imports.ts"
import { variableOf } from "../../../lib/scope.ts"
import { resolveConst } from "../internal/bindings.ts"
import { schemaAdapter } from "../internal/tagged-schema-codecs.ts"

const isCodec = (
  context: Context,
  init: ESTree.Node | null | undefined
): boolean => {
  if (init === null || init === undefined) {
    return false
  }
  const value = resolveConst(context, init)
  return (
    value.type === "CallExpression" &&
    schemaAdapter(context, value.callee)?.kind === "codec"
  )
}

const PARSER_VERBS: ReadonlyMap<string, string> = new Map([
  ["decode", "parse"],
  ["encode", "serialize"],
])

const CODEC_NAME = /^(decode|encode)([A-Z].*)$/u

const suggestedName = (name: string): string => {
  const [, verb = "", subject = ""] = CODEC_NAME.exec(name) ?? []
  const parserVerb = PARSER_VERBS.get(verb)
  return parserVerb === undefined ? name : `${parserVerb}${subject}`
}

export const noExportedDecoder: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow exporting a raw `Schema` codec; export a named unary parser that maps the schema error instead.",
    },
    schema: [],
    messages: {
      exportedDecoder:
        "Keep the Schema codec private and export a named unary parser: `export const {{suggested}} = (input: unknown) => decode(input).pipe(Effect.mapError(…))`.",
    },
  },
  createOnce(context) {
    const report = (node: ESTree.Node, name: string): void => {
      context.report({
        node,
        messageId: "exportedDecoder",
        data: { suggested: suggestedName(name) },
      })
    }
    const isCodecBinding = (local: ESTree.Node): boolean => {
      if (local.type !== "Identifier") {
        return false
      }
      const [definition] = variableOf(context, local)?.defs ?? []
      return (
        definition?.node.type === "VariableDeclarator" &&
        isCodec(context, definition.node.init)
      )
    }
    return {
      ExportNamedDeclaration(node) {
        const { declaration } = node
        if (declaration?.type === "VariableDeclaration") {
          for (const declarator of declaration.declarations) {
            if (
              declarator.id.type === "Identifier" &&
              isCodec(context, declarator.init)
            ) {
              report(declarator, declarator.id.name)
            }
          }
          return
        }
        if (node.source !== null) {
          return
        }
        for (const specifier of node.specifiers) {
          if (isCodecBinding(specifier.local)) {
            report(specifier, importedName(specifier.exported))
          }
        }
      },
      ExportDefaultDeclaration(node) {
        const { declaration } = node
        if (
          declaration.type === "Identifier"
            ? isCodecBinding(declaration)
            : isCodec(context, declaration)
        ) {
          report(node, "parse")
        }
      },
    }
  },
})
