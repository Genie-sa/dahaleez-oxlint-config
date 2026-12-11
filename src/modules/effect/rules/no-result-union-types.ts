import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { keyName } from "../../../lib/ast.ts"
import { isEffectSource } from "../../../lib/effect-imports.ts"
import { importsFrom } from "../../../lib/imports.ts"

const RESULT_NAME = /(?:Result|Outcome|Failure)$/
const DEFAULT_DISCRIMINANTS: ReadonlyArray<string> = ["ok", "success"]
const TAG_KEYS: ReadonlyArray<string> = ["_tag", "kind", "status"]
const RESULT_TAGS: ReadonlySet<string> = new Set([
  "Ok",
  "Err",
  "Success",
  "Failure",
  "ok",
  "error",
])

const isStringArray = (value: unknown): value is ReadonlyArray<string> =>
  Array.isArray(value) && value.every((item) => typeof item === "string")

const stringListOption = (
  options: unknown,
  key: string
): ReadonlyArray<string> | undefined => {
  if (typeof options !== "object" || options === null) {
    return undefined
  }
  const value: unknown = Object.getOwnPropertyDescriptor(options, key)?.value
  return isStringArray(value) ? value : undefined
}

const literalValues = (
  type: ESTree.TSType
): ReadonlyArray<unknown> | undefined => {
  if (type.type === "TSLiteralType") {
    return type.literal.type === "Literal" ? [type.literal.value] : undefined
  }
  if (type.type !== "TSUnionType") {
    return undefined
  }
  const values = type.types.map((member) => literalValues(member))
  return values.every((value) => value !== undefined)
    ? values.flat()
    : undefined
}

/** The literal values `key` takes in `member`; `undefined` when the key is absent or not literal-typed. */
const literalsOf = (
  member: ESTree.TSTypeLiteral,
  key: string
): ReadonlyArray<unknown> | undefined => {
  for (const signature of member.members) {
    if (
      signature.type === "TSPropertySignature" &&
      keyName(signature.key, signature.computed) === key
    ) {
      const type = signature.typeAnnotation?.typeAnnotation
      return type === undefined ? undefined : literalValues(type)
    }
  }
  return undefined
}

/** The literal values `key` takes across the union; `undefined` unless every member gives it one. */
const valuesOf = (
  members: ReadonlyArray<ESTree.TSTypeLiteral>,
  key: string
): ReadonlyArray<unknown> | undefined => {
  const values = members.map((member) => literalsOf(member, key))
  return values.every((value) => value !== undefined)
    ? values.flat()
    : undefined
}

const isBooleanResult = (values: ReadonlyArray<unknown> | undefined): boolean =>
  values !== undefined &&
  values.every((value) => typeof value === "boolean") &&
  values.includes(true) &&
  values.includes(false)

const isTaggedResult = (values: ReadonlyArray<unknown> | undefined): boolean =>
  values !== undefined &&
  values.every(
    (value) => typeof value === "string" && RESULT_TAGS.has(value)
  ) &&
  new Set(values).size > 1

const propertyKeys = (member: ESTree.TSTypeLiteral): ReadonlyArray<string> =>
  member.members.flatMap((signature) => {
    const key =
      signature.type === "TSPropertySignature"
        ? keyName(signature.key, signature.computed)
        : undefined
    return key === undefined ? [] : [key]
  })

/** A result-named union discriminated by a domain tag: `{ kind: "loaded"; … } | { kind: "lost" }`. */
const sharesLiteralKey = (
  members: ReadonlyArray<ESTree.TSTypeLiteral>
): boolean =>
  [...new Set(members.flatMap((member) => propertyKeys(member)))].some(
    (key) =>
      members.filter((member) => literalsOf(member, key) !== undefined)
        .length >= 2
  )

export const noResultUnionTypes: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow hand-written success-or-failure union types in files that use Effect.",
    },
    schema: [
      {
        type: "object",
        properties: {
          discriminants: {
            type: "array",
            items: { type: "string" },
            description:
              'Keys whose `true`/`false` literal split marks a result union. Replaces the default `["ok", "success"]`.',
          },
          allow: {
            type: "array",
            items: { type: "string" },
            description: "Type alias names to skip.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      resultUnion:
        "Return `Effect<A, E>` with the failures as tagged errors in `E` instead of `{{name}}`, or use `Result`/`Exit` from `effect` at a non-Effect boundary: `{{name}}` re-implements a Result and hides its failures from the error channel.",
    },
  },
  createOnce(context) {
    let discriminants: ReadonlyArray<string> = DEFAULT_DISCRIMINANTS
    let allow: ReadonlySet<string> = new Set()
    return {
      before() {
        const [options] = context.options
        discriminants =
          stringListOption(options, "discriminants") ?? DEFAULT_DISCRIMINANTS
        allow = new Set(stringListOption(options, "allow") ?? [])
        return importsFrom(context.sourceCode.ast, isEffectSource)
      },
      TSTypeAliasDeclaration(node) {
        const union = node.typeAnnotation
        const { name } = node.id
        if (union.type !== "TSUnionType" || allow.has(name)) {
          return
        }
        const members = union.types.filter(
          (member): member is ESTree.TSTypeLiteral =>
            member.type === "TSTypeLiteral"
        )
        const isResult =
          members.length >= 2 &&
          ((RESULT_NAME.test(name) && sharesLiteralKey(members)) ||
            discriminants.some((key) =>
              isBooleanResult(valuesOf(members, key))
            ) ||
            TAG_KEYS.some((key) => isTaggedResult(valuesOf(members, key))))
        if (isResult) {
          context.report({
            node: node.id,
            messageId: "resultUnion",
            data: { name },
          })
        }
      },
    }
  },
})
