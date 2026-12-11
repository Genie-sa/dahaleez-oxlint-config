import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { keyName, staticString, unwrapExpression } from "../../../lib/ast.ts"
import { isEffectMember, isEffectSource } from "../../../lib/effect-imports.ts"
import { importsFrom } from "../../../lib/imports.ts"
import { isSchemaApplication } from "../internal/tagged-schema-codecs.ts"

const PATTERN_MATCHERS: ReadonlySet<string> = new Set([
  "when",
  "whenOr",
  "whenAnd",
  "not",
])

const isTypeWrapper = (node: ESTree.Node): boolean =>
  unwrapExpression(node) !== node

/** The call `node` is an argument of, looking out through enclosing object and array literals and type-only wrappers. */
const enclosingCall = (
  node: ESTree.Node
): ESTree.CallExpression | undefined => {
  let current = node
  for (let parent = current.parent; parent !== null; parent = parent.parent) {
    if (
      parent.type === "CallExpression" &&
      parent.arguments.some((argument) => argument === current)
    ) {
      return parent
    }
    const enclosesValue =
      (parent.type === "Property" && parent.value === current) ||
      parent.type === "ObjectExpression" ||
      parent.type === "ArrayExpression" ||
      isTypeWrapper(parent)
    if (!enclosesValue) {
      return undefined
    }
    current = parent
  }
  return undefined
}

/** A literal that describes a value instead of building one: a `Match` pattern, or input a schema decodes. */
const isDescription = (context: Context, object: ESTree.Node): boolean => {
  const call = enclosingCall(object)
  return (
    call !== undefined &&
    (isEffectMember(context, call.callee, "Match", PATTERN_MATCHERS) ||
      isSchemaApplication(context, call))
  )
}

const literalTag = (
  object: ESTree.ObjectExpression
): ESTree.ObjectProperty | undefined =>
  object.properties.find(
    (property): property is ESTree.ObjectProperty =>
      property.type === "Property" &&
      keyName(property.key, property.computed) === "_tag" &&
      staticString(property.value) !== undefined
  )

export const noManualTaggedConstruction: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow object literals with a hand-written `_tag` in Effect files; build tagged values through their constructor.",
    },
    schema: [],
    messages: {
      manualConstruction:
        "Build the tagged value through its constructor instead of writing `_tag` by hand: `Variant.make({ … })` for a `Schema.TaggedStruct` or `Schema.TaggedClass`, `new Variant({ … })` for a `Data.TaggedClass`, or a `Data.taggedEnum` variant.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return importsFrom(context.sourceCode.ast, isEffectSource)
      },
      ObjectExpression(node) {
        const tag = literalTag(node)
        if (tag !== undefined && !isDescription(context, node)) {
          context.report({ node: tag, messageId: "manualConstruction" })
        }
      },
    }
  },
})
