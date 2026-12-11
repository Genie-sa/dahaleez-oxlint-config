import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  classifySource,
  effectRef,
  isEffectMember,
} from "../../../lib/effect-imports.ts"
import { importOf } from "../../../lib/imports.ts"

const NONE: ReadonlySet<string> = new Set(["none"])
const NULLISH_GETTERS: ReadonlyMap<string, string> = new Map([
  ["getOrUndefined", "undefined"],
  ["getOrNull", "null"],
])

/**
 * The members a type name reads off the Schema module, however Schema was
 * imported, type-only imports included: `Schema.Schema.Type` reads
 * `["Schema", "Type"]`; `S.Unknown` and `E.Schema.Unknown` read `["Unknown"]`.
 */
const schemaMembers = (
  context: Context,
  name: ESTree.TSTypeName | ESTree.TSTypeQueryExprName
): ReadonlyArray<string> | undefined => {
  const path: Array<string> = []
  let root: ESTree.Node = name
  while (root.type === "TSQualifiedName") {
    path.unshift(root.right.name)
    root = root.left
  }
  if (root.type !== "Identifier") {
    return undefined
  }
  const binding = importOf(context, root)
  const source =
    binding === undefined ? undefined : classifySource(binding.source)
  if (
    binding === undefined ||
    source === undefined ||
    source.kind === "internal"
  ) {
    return undefined
  }
  if (source.kind === "moduleFile") {
    if (source.module !== "Schema") {
      return undefined
    }
    return binding.imported === undefined ? path : [binding.imported, ...path]
  }
  if (binding.imported !== undefined) {
    return binding.imported === "Schema" ? path : undefined
  }
  const [module, ...members] = path
  return module === "Schema" ? members : undefined
}

const readsSchema = (
  context: Context,
  name: ESTree.TSTypeName | ESTree.TSTypeQueryExprName,
  members: ReadonlyArray<string>
): boolean => {
  const read = schemaMembers(context, name)
  return (
    read !== undefined &&
    read.length === members.length &&
    read.every((member, index) => member === members[index])
  )
}

export const noLintEvasion: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow spelling `undefined`, `null` or `unknown` through Effect APIs (`Option.getOrUndefined(Option.none())`, `typeof Schema.Unknown.Type`) to slip past the rules that forbid them.",
    },
    schema: [],
    messages: {
      nullishSpelling:
        "Write `{{value}}`: `Option.{{getter}}(Option.none())` spells it to dodge a rule. Add a reasoned suppression where a rule forbids it, or model the absence as an `Option`.",
      unknownSpelling:
        "Write `unknown`: this spells it to dodge a rule. Add a reasoned suppression where a rule forbids it, or name the type the value has.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("effect")
      },
      CallExpression(node) {
        const [argument] = node.arguments
        const getter = effectRef(context, node.callee)
        const value =
          getter?.module === "Option"
            ? NULLISH_GETTERS.get(getter.member)
            : undefined
        if (
          getter !== undefined &&
          value !== undefined &&
          argument?.type === "CallExpression" &&
          isEffectMember(context, argument.callee, "Option", NONE)
        ) {
          context.report({
            node,
            messageId: "nullishSpelling",
            data: { getter: getter.member, value },
          })
        }
      },
      TSTypeReference(node) {
        const [argument] = node.typeArguments?.params ?? []
        if (
          argument?.type === "TSTypeQuery" &&
          readsSchema(context, node.typeName, ["Schema", "Type"]) &&
          readsSchema(context, argument.exprName, ["Unknown"])
        ) {
          context.report({ node, messageId: "unknownSpelling" })
        }
      },
      TSTypeQuery(node) {
        if (readsSchema(context, node.exprName, ["Unknown", "Type"])) {
          context.report({ node, messageId: "unknownSpelling" })
        }
      },
    }
  },
})
