import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { keyName, staticString } from "../../../lib/ast.ts"
import {
  effectFactorySuperclass,
  isEffectSource,
} from "../../../lib/effect-imports.ts"
import { importsFrom } from "../../../lib/imports.ts"

const declaresTag = (body: ESTree.ClassBody): boolean =>
  body.body.some(
    (member) =>
      (member.type === "PropertyDefinition" ||
        (member.type === "MethodDefinition" && member.kind === "get")) &&
      !member.static &&
      keyName(member.key, member.computed) === "_tag"
  )

const classIdentifier = (
  node: ESTree.Class
): ESTree.BindingIdentifier | undefined => {
  if (node.id !== null) {
    return node.id
  }
  const { parent } = node
  return parent.type === "VariableDeclarator" &&
    parent.init === node &&
    parent.id.type === "Identifier"
    ? parent.id
    : undefined
}

export const taggedErrorShape: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require a `Schema.TaggedError` class to end in `Error` and carry its class name as `_tag`, and Effect code to declare tagged classes with Schema instead of a hand-written `_tag`.",
    },
    fixable: "code",
    schema: [],
    messages: {
      tagMismatch:
        "Set the tag to the class name `{{name}}` (got `{{tag}}`): `catchTag` and the encoded error key on `_tag`.",
      suffix:
        "Rename the class to `{{name}}Error`: error classes end in `Error`.",
      manualTag:
        "Declare the class with `Schema.TaggedError` (or `Schema.TaggedClass` for data) instead of a hand-written `_tag`.",
    },
  },
  createOnce(context) {
    let checksManualTags = false
    const check = (node: ESTree.Class): void => {
      const tagCall = effectFactorySuperclass(
        context,
        node,
        "Schema",
        "TaggedError"
      )
      const id = classIdentifier(node)
      if (tagCall === undefined) {
        if (checksManualTags && declaresTag(node.body)) {
          context.report({ node: id ?? node, messageId: "manualTag" })
        }
        return
      }
      if (id === undefined) {
        return
      }
      const [tag] = tagCall.arguments
      const tagValue = tag === undefined ? undefined : staticString(tag)
      if (tag !== undefined && tagValue !== undefined && tagValue !== id.name) {
        context.report({
          node: tag,
          messageId: "tagMismatch",
          data: { name: id.name, tag: tagValue },
          fix: (fixer) => fixer.replaceText(tag, JSON.stringify(id.name)),
        })
      }
      if (!id.name.endsWith("Error")) {
        context.report({
          node: id,
          messageId: "suffix",
          data: { name: id.name },
        })
      }
    }
    return {
      before() {
        checksManualTags = importsFrom(context.sourceCode.ast, isEffectSource)
      },
      ClassDeclaration: check,
      ClassExpression: check,
    }
  },
})
