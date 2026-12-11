import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { keyName } from "../../../lib/ast.ts"
import { importsEffect } from "../internal/tagged-control-flow.ts"

const isVariantTag = (member: ESTree.TSSignature): boolean => {
  if (
    member.type !== "TSPropertySignature" ||
    keyName(member.key, member.computed) !== "_tag"
  ) {
    return false
  }
  const type = member.typeAnnotation?.typeAnnotation
  return (
    type?.type === "TSLiteralType" &&
    type.literal.type === "Literal" &&
    typeof type.literal.value === "string" &&
    type.literal.value.length > 0
  )
}

export const preferSchemaTaggedUnion: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require tagged unions in Effect files to be declared with `Schema.TaggedUnion` instead of a union of inline `_tag` object types.",
    },
    schema: [],
    messages: {
      taggedUnion:
        "Declare this tagged union with `Schema.TaggedUnion({ Tag: fields, … })` (or `Schema.TaggedError` classes for failures), so each variant gets a constructor, a guard and a codec.",
    },
  },
  createOnce(context) {
    let effectFile = false
    return {
      Program(node) {
        effectFile = importsEffect(node)
      },
      TSUnionType(node) {
        if (!effectFile) {
          return
        }
        const tagged = node.types.filter(
          (type) =>
            type.type === "TSTypeLiteral" &&
            type.members.some((member) => isVariantTag(member))
        )
        if (tagged.length >= 2) {
          context.report({ node, messageId: "taggedUnion" })
        }
      },
    }
  },
})
