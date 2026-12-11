import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { isFunctionNode } from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"

const REPLACEMENT_BY_SUBJECT: ReadonlyMap<string, string> = new Map([
  ["Record", "Predicate.isObject"],
  ["Object", "Predicate.isObject"],
  ["PlainObject", "Predicate.isObject"],
  ["Dict", "Predicate.isObject"],
  ["String", "Predicate.isString"],
  ["Number", "Predicate.isNumber"],
  ["Boolean", "Predicate.isBoolean"],
  ["BigInt", "Predicate.isBigInt"],
  ["Symbol", "Predicate.isSymbol"],
  ["Function", "Predicate.isFunction"],
  ["Array", "Array.isArray"],
  ["Defined", "Predicate.isNotUndefined"],
  ["Undefined", "Predicate.isUndefined"],
  ["Nullish", "Predicate.isNullish"],
  ["Null", "Predicate.isNull"],
  ["Present", "Predicate.isNotNullish"],
  ["NonEmptyString", "Schema.is(Schema.NonEmptyString)"],
  ["Error", "Predicate.isError"],
  ["Promise", "Predicate.isPromise"],
  ["PromiseLike", "Predicate.isPromiseLike"],
  ["Date", "Predicate.isDate"],
  ["RegExp", "Predicate.isRegExp"],
  ["Map", "Predicate.isMap"],
  ["Set", "Predicate.isSet"],
  ["Iterable", "Predicate.isIterable"],
  ["PropertyKey", "Predicate.isPropertyKey"],
])

const NEGATED_REPLACEMENT_BY_SUBJECT: ReadonlyMap<string, string> = new Map([
  ["Defined", "Predicate.isUndefined"],
  ["Undefined", "Predicate.isNotUndefined"],
  ["Nullish", "Predicate.isNotNullish"],
  ["Null", "Predicate.isNotNull"],
  ["Present", "Predicate.isNullish"],
])

const GUARD_NAME = /^is(?:No[nt])?([A-Z]\w*)$/u
const NEGATED_NAME = /^isNo[nt][A-Z]/u

const replacementForName = (name: string): string | undefined => {
  const whole = REPLACEMENT_BY_SUBJECT.get(name.slice("is".length))
  if (whole !== undefined) {
    return whole
  }
  const subject = GUARD_NAME.exec(name)?.[1]
  if (subject === undefined || !NEGATED_NAME.test(name)) {
    return undefined
  }
  const positive = REPLACEMENT_BY_SUBJECT.get(subject)
  return (
    NEGATED_REPLACEMENT_BY_SUBJECT.get(subject) ??
    (positive === undefined ? undefined : `Predicate.not(${positive})`)
  )
}

const isUnknownArray = (type: ESTree.TSType): boolean => {
  if (type.type === "TSArrayType") {
    return type.elementType.type === "TSUnknownKeyword"
  }
  return (
    type.type === "TSTypeOperator" &&
    type.operator === "readonly" &&
    isUnknownArray(type.typeAnnotation)
  )
}

const replacementForObjectLiteral = (
  type: ESTree.TSTypeLiteral
): string | undefined => {
  const unknownMembers = type.members.every(
    (member) =>
      (member.type === "TSPropertySignature" ||
        member.type === "TSIndexSignature") &&
      member.typeAnnotation?.typeAnnotation.type === "TSUnknownKeyword"
  )
  if (type.members.length === 0 || !unknownMembers) {
    return undefined
  }
  return type.members.some((member) => member.type === "TSPropertySignature")
    ? "Predicate.hasProperty"
    : "Predicate.isObject"
}

const replacementForReference = (
  type: ESTree.TSTypeReference
): string | undefined => {
  if (type.typeName.type !== "Identifier") {
    return undefined
  }
  const [element] = type.typeArguments?.params ?? []
  switch (type.typeName.name) {
    case "Record":
      return "Predicate.isObject"
    case "Function":
      return "Predicate.isFunction"
    case "Array":
    case "ReadonlyArray":
      return element?.type === "TSUnknownKeyword" ? "Array.isArray" : undefined
    default:
      return undefined
  }
}

const replacementForAssertedType = (
  type: ESTree.TSType
): string | undefined => {
  switch (type.type) {
    case "TSObjectKeyword":
      return "Predicate.isObjectKeyword"
    case "TSStringKeyword":
      return "Predicate.isString"
    case "TSNumberKeyword":
      return "Predicate.isNumber"
    case "TSBooleanKeyword":
      return "Predicate.isBoolean"
    case "TSBigIntKeyword":
      return "Predicate.isBigInt"
    case "TSSymbolKeyword":
      return "Predicate.isSymbol"
    case "TSTypeReference":
      return replacementForReference(type)
    case "TSTypeLiteral":
      return replacementForObjectLiteral(type)
    default:
      return isUnknownArray(type) ? "Array.isArray" : undefined
  }
}

const typePredicate = (
  fn: FunctionNode
): ESTree.TSTypePredicate | undefined => {
  const returned = fn.returnType?.typeAnnotation
  return returned?.type === "TSTypePredicate" && !returned.asserts
    ? returned
    : undefined
}

/** The function's one parameter, when it takes `unknown`, `any` or an unannotated value: the input of a runtime guard. */
const untypedInput = (
  fn: FunctionNode
): ESTree.BindingIdentifier | undefined => {
  const [param, ...rest] = fn.params
  if (rest.length > 0 || param?.type !== "Identifier") {
    return undefined
  }
  const annotation = param.typeAnnotation?.typeAnnotation.type
  return annotation === undefined ||
    annotation === "TSUnknownKeyword" ||
    annotation === "TSAnyKeyword"
    ? param
    : undefined
}

const replacementForPredicate = (fn: FunctionNode): string | undefined => {
  const predicate = typePredicate(fn)
  const input = untypedInput(fn)
  const type = predicate?.typeAnnotation?.typeAnnotation
  return input !== undefined &&
    input.typeAnnotation?.typeAnnotation.type === "TSUnknownKeyword" &&
    predicate?.parameterName.type === "Identifier" &&
    predicate.parameterName.name === input.name &&
    type !== undefined
    ? replacementForAssertedType(type)
    : undefined
}

const asserted = (fn: FunctionNode): boolean => {
  const returned = fn.returnType?.typeAnnotation
  return returned?.type === "TSTypePredicate" && returned.asserts
}

export const noHandRolledTypeGuards: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow hand-written runtime type guards that a `Predicate` guard or `Schema.is` already provides.",
    },
    schema: [],
    messages: {
      handRolled:
        "Replace the hand-written `{{name}}` guard with `{{suggestion}}` from `effect`.",
    },
  },
  createOnce(context) {
    const check = (id: ESTree.BindingIdentifier, fn: FunctionNode): void => {
      if (asserted(fn)) {
        return
      }
      const suggestion =
        replacementForPredicate(fn) ??
        (untypedInput(fn) === undefined
          ? undefined
          : replacementForName(id.name))
      if (suggestion !== undefined) {
        context.report({
          node: id,
          messageId: "handRolled",
          data: { name: id.name, suggestion },
        })
      }
    }
    return {
      FunctionDeclaration(node) {
        if (node.id !== null) {
          check(node.id, node)
        }
      },
      VariableDeclarator(node) {
        const { id, init } = node
        if (id.type === "Identifier" && isFunctionNode(init)) {
          check(id, init)
        }
      },
    }
  },
})
