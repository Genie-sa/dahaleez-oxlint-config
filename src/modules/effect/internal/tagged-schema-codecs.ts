import type { Context, ESTree } from "@oxlint/plugins"

import { unwrapExpression } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"

const codecNames = (results: ReadonlyArray<string>): ReadonlySet<string> =>
  new Set(
    ["decode", "encode"].flatMap((direction) =>
      ["", "Unknown"].flatMap((input) =>
        results.map((result) => `${direction}${input}${result}`)
      )
    )
  )

const RESULTS = ["Effect", "Exit", "Option", "Promise", "Result", "Sync"]

/** The curried codec factories effect 4.1.7 exports: `SchemaParser` has every `Schema` one but the `Option` variants. */
const CODECS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["Schema", codecNames(RESULTS)],
  ["SchemaParser", codecNames(RESULTS.filter((result) => result !== "Option"))],
])

const DATA_FIRST_ASSERTS = new Set(["asserts"])

export interface SchemaAdapter {
  readonly member: string
  readonly kind: "codec" | "guard"
}

/** The `Schema` or `SchemaParser` member `node` names when it builds a parser from a schema: a `decode*`/`encode*` codec, or the `is` guard. */
export const schemaAdapter = (
  context: Context,
  node: ESTree.Node
): SchemaAdapter | undefined => {
  const ref = effectRef(context, unwrapExpression(node))
  if (ref === undefined) {
    return undefined
  }
  if (CODECS.get(ref.module)?.has(ref.member) === true) {
    return { member: ref.member, kind: "codec" }
  }
  return ref.member === "is" &&
    (ref.module === "Schema" || ref.module === "SchemaParser")
    ? { member: ref.member, kind: "guard" }
    : undefined
}

/** `call` runs a schema over its arguments: `Schema.decodeUnknownSync(S)(input)`, `Schema.is(S)(input)` or `Schema.asserts(S, input)`. */
export const isSchemaApplication = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const callee = unwrapExpression(call.callee)
  if (callee.type === "CallExpression") {
    return schemaAdapter(context, callee.callee) !== undefined
  }
  const ref = effectRef(context, callee)
  return (
    ref !== undefined &&
    (ref.module === "Schema" || ref.module === "SchemaParser") &&
    DATA_FIRST_ASSERTS.has(ref.member)
  )
}
