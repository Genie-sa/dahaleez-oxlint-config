import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  keyName,
  memberPropertyName,
  unwrapExpression,
} from "../../../lib/ast.ts"
import {
  constInitializer,
  isGlobalNamed,
  variableOf,
} from "../../../lib/scope.ts"
import type { TsrsFile } from "../../../lib/tsrs.ts"
import { propertyNames, typedVerdicts, unionParts } from "../internal/typed.ts"

const ERROR_CONSTRUCTORS: ReadonlyArray<string> = [
  "Error",
  "AggregateError",
  "EvalError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "TypeError",
  "URIError",
  "DOMException",
]

const ERROR_PROPERTIES: ReadonlyArray<string> = ["name", "message", "stack"]

const isStringify = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const callee = unwrapExpression(call.callee)
  return (
    callee.type === "MemberExpression" &&
    memberPropertyName(callee) === "stringify" &&
    isGlobalNamed(context, callee.object, "JSON")
  )
}

const isNativeErrorConstruction = (
  context: Context,
  node: ESTree.Node
): boolean =>
  node.type === "NewExpression" &&
  ERROR_CONSTRUCTORS.some((name) => isGlobalNamed(context, node.callee, name))

/** Without types: a `catch` binding, a native `new Error(…)`, or a `const` holding one. */
const isErrorBySyntax = (context: Context, node: ESTree.Node): boolean => {
  const value = unwrapExpression(node)
  if (isNativeErrorConstruction(context, value)) {
    return true
  }
  if (value.type !== "Identifier") {
    return false
  }
  if (variableOf(context, value)?.defs[0]?.type === "CatchClause") {
    return true
  }
  const initializer = constInitializer(context, value)
  return (
    initializer !== undefined &&
    isNativeErrorConstruction(context, unwrapExpression(initializer))
  )
}

const isNullish = (context: Context, node: ESTree.Node): boolean => {
  const value = unwrapExpression(node)
  return (
    (value.type === "Literal" && value.value === null && !("regex" in value)) ||
    isGlobalNamed(context, value, "undefined")
  )
}

const hasToJson = (node: ESTree.ObjectExpression): boolean =>
  node.properties.some(
    (property) =>
      property.type === "Property" &&
      keyName(property.key, property.computed) === "toJSON"
  )

/** The values the serializer reaches without a hook: the argument, or the members of an object or array literal. */
const serializedValues = (node: ESTree.Node): ReadonlyArray<ESTree.Node> => {
  const value = unwrapExpression(node)
  if (value.type === "ObjectExpression") {
    return hasToJson(value)
      ? []
      : value.properties.flatMap((property) =>
          property.type === "Property" ? [property.value] : []
        )
  }
  if (value.type === "ArrayExpression") {
    return value.elements.flatMap((element) =>
      element === null || element.type === "SpreadElement" ? [] : [element]
    )
  }
  return [value]
}

/** An Error-shaped type with no `toJSON` of its own: `name`, `message` and `stack`, all non-enumerable on a native Error. */
const areErrors = (
  file: TsrsFile,
  values: ReadonlyArray<ESTree.Node>
): ReadonlyArray<boolean> => {
  const parts = unionParts(file, file.typesOf(values))
  const flat = parts.flatMap((members) => members ?? [])
  const names = propertyNames(file, flat)
  let next = 0
  return parts.map((members) => {
    const count = members?.length ?? 0
    const slice = names.slice(next, next + count)
    next += count
    return slice.some(
      (properties) =>
        properties !== undefined &&
        ERROR_PROPERTIES.every((name) => properties.includes(name)) &&
        !properties.includes("toJSON")
    )
  })
}

export const noJsonStringifyError: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `JSON.stringify` of an Error, directly or as a member of an object or array literal: its `message` and `stack` are non-enumerable, so it serializes as `{}`.",
    },
    schema: [],
    messages: {
      stringifyError:
        "Serialize the error's fields explicitly (`{ name: error.name, message: error.message, stack: error.stack }`) or use an error-aware serializer: `JSON.stringify` drops a native Error's non-enumerable `message` and `stack` and writes `{}`.",
    },
  },
  createOnce(context) {
    const candidates: Array<ESTree.Node> = []
    return {
      before() {
        candidates.length = 0
        return context.sourceCode.text.includes("stringify")
      },
      CallExpression(node) {
        const [value, replacer] = node.arguments
        if (
          value === undefined ||
          value.type === "SpreadElement" ||
          !isStringify(context, node) ||
          (replacer !== undefined && !isNullish(context, replacer))
        ) {
          return
        }
        candidates.push(...serializedValues(value))
      },
      "Program:exit"() {
        const typed = typedVerdicts(context, candidates, areErrors)
        for (const [index, candidate] of candidates.entries()) {
          if (typed?.[index] === true || isErrorBySyntax(context, candidate)) {
            context.report({ node: candidate, messageId: "stringifyError" })
          }
        }
      },
    }
  },
})
