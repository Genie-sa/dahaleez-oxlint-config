import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import {
  isFunctionNode,
  keyName,
  unwrapExpression,
  walk,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { tsrsServices } from "../../../lib/tsrs.ts"
import type { TsrsFile, TsrsType } from "../../../lib/tsrs.ts"

const PAGE_PARAM_KEYS: ReadonlySet<string> = new Set([
  "getNextPageParam",
  "getPreviousPageParam",
])

const COMPARISON: ReadonlySet<string> = new Set([
  "==",
  "!=",
  "===",
  "!==",
  "<",
  "<=",
  ">",
  ">=",
  "in",
  "instanceof",
])

/** An expression whose value is a boolean by its shape alone: `!x`, `a === b`, `true`. */
const isBooleanShaped = (node: ESTree.Node): boolean => {
  const unwrapped = unwrapExpression(node)
  switch (unwrapped.type) {
    case "Literal":
      return typeof unwrapped.value === "boolean"
    case "UnaryExpression":
      return unwrapped.operator === "!"
    case "BinaryExpression":
      return COMPARISON.has(unwrapped.operator)
    default:
      return false
  }
}

/** Whether the syntax alone shows a path on which `node` evaluates to `false`. */
const mayBeFalse = (node: ESTree.Node): boolean => {
  const unwrapped = unwrapExpression(node)
  switch (unwrapped.type) {
    case "Literal":
      return unwrapped.value === false
    case "ConditionalExpression":
      return mayBeFalse(unwrapped.consequent) || mayBeFalse(unwrapped.alternate)
    case "LogicalExpression":
      return (
        mayBeFalse(unwrapped.right) ||
        (unwrapped.operator === "&&" && isBooleanShaped(unwrapped.left))
      )
    case "SequenceExpression": {
      const last = unwrapped.expressions.at(-1)
      return last !== undefined && mayBeFalse(last)
    }
    default:
      return false
  }
}

const returnedValues = (fn: FunctionNode): ReadonlyArray<ESTree.Node> => {
  const { body } = fn
  if (body === null) {
    return []
  }
  if (body.type !== "BlockStatement") {
    return [body]
  }
  const values: Array<ESTree.Node> = []
  walk(body, (node) => {
    if (isFunctionNode(node)) {
      return false
    }
    if (node.type === "ReturnStatement" && node.argument !== null) {
      values.push(node.argument)
    }
    return undefined
  })
  return values
}

const includesBoolean = (
  file: TsrsFile,
  types: ReadonlyArray<TsrsType>
): ReadonlyArray<boolean> => {
  const booleanFlags = file.flags.Boolean | file.flags.BooleanLiteral
  const unions = types.filter((type) => type.isUnionType())
  const members = new Map(
    file
      .batch(unions.map((type) => type.getTypes.gen()))
      .map((found, index) => [unions[index], found ?? []])
  )
  return types.map((type) =>
    [type, ...(members.get(type) ?? [])].some(
      (member) => (member.flags & booleanFlags) !== 0
    )
  )
}

export const nextPageParamUndefined: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require `getNextPageParam` and `getPreviousPageParam` to end the list with `undefined` or `null`, never `false`.",
    },
    schema: [],
    messages: {
      noFalse:
        "Return `undefined` or `null` when there is no further page, `last.hasMore ? last.cursor : undefined`. TanStack Query v5 reads `false` as the next page param, so `hasNextPage` stays true and the list keeps fetching.",
    },
  },
  createOnce(context) {
    let unresolved: Array<ESTree.Node> = []
    return {
      before() {
        unresolved = []
        return context.sourceCode.text.includes("PageParam")
      },
      Property(node) {
        const key = keyName(node.key, node.computed)
        if (
          key === undefined ||
          !PAGE_PARAM_KEYS.has(key) ||
          !isFunctionNode(node.value)
        ) {
          return
        }
        for (const value of returnedValues(node.value)) {
          if (mayBeFalse(value)) {
            context.report({ node: value, messageId: "noFalse" })
          } else {
            unresolved.push(value)
          }
        }
      },
      "Program:exit"() {
        if (unresolved.length === 0) {
          return
        }
        const flagged = tsrsServices(context)?.run((file) => {
          const found = file.typesOf(unresolved).flatMap((type, index) => {
            const value = unresolved[index]
            return type === undefined || value === undefined
              ? []
              : [{ type, value }]
          })
          const booleans = includesBoolean(
            file,
            found.map(({ type }) => type)
          )
          return found.filter((_, index) => booleans[index] === true)
        })
        for (const { value } of flagged ?? []) {
          context.report({ node: value, messageId: "noFalse" })
        }
      },
    }
  },
})
