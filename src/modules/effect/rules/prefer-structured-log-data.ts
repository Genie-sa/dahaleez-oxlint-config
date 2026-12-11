import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  isFunctionNode,
  staticMemberName,
  staticString,
  unwrapChain,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { effectRef, isEffectMember } from "../../../lib/effect-imports.ts"
import { isGlobalNamed, variableOf } from "../../../lib/scope.ts"
import { tsrsServices } from "../../../lib/tsrs.ts"
import type { TsrsFile } from "../../../lib/tsrs.ts"

const LOG_FUNCTIONS = new Set([
  "log",
  "logDebug",
  "logError",
  "logFatal",
  "logInfo",
  "logTrace",
  "logWarning",
])
const LOG_WITH_LEVEL = new Set(["logWithLevel"])

/** Effect operators whose last argument is a handler that receives a `Cause`. */
const CAUSE_HANDLERS = new Set([
  "catchCause",
  "catchCauseIf",
  "onError",
  "tapCause",
  "tapCauseIf",
])

// why: every `Cause` carries this brand (effect/Cause `TypeId`), so a property check finds one structurally.
const CAUSE_BRAND = "~effect/Cause"

const isLogCall = (context: Context, call: ESTree.CallExpression): boolean => {
  const { callee } = call
  return (
    isEffectMember(context, callee, "Effect", LOG_FUNCTIONS) ||
    (callee.type === "CallExpression" &&
      isEffectMember(context, callee.callee, "Effect", LOG_WITH_LEVEL))
  )
}

// why: `JSON.stringify(value, null, 2)` formats text on purpose, so only the one-argument form counts.
const isJsonStringify = (
  context: Context,
  argument: ESTree.Expression
): boolean => {
  const call = unwrapChain(argument)
  return (
    call.type === "CallExpression" &&
    call.arguments.length === 1 &&
    call.callee.type === "MemberExpression" &&
    staticMemberName(call.callee) === "stringify" &&
    isGlobalNamed(context, call.callee.object, "JSON")
  )
}

const isFixedText = (node: ESTree.Node): boolean => {
  const text = unwrapExpression(node)
  return text.type === "BinaryExpression" && text.operator === "+"
    ? isFixedText(text.left) && isFixedText(text.right)
    : staticString(text) !== undefined
}

const isDynamicMessage = (argument: ESTree.Expression): boolean => {
  const message = unwrapExpression(argument)
  if (message.type === "TemplateLiteral") {
    return message.expressions.length > 0
  }
  return (
    message.type === "BinaryExpression" &&
    message.operator === "+" &&
    !(isFixedText(message.left) && isFixedText(message.right))
  )
}

/** The first parameter of a handler passed last to `Effect.catchCause`, `Effect.tapCause` or `Effect.onError`. */
const isCauseParameter = (
  context: Context,
  identifier: ESTree.IdentifierReference
): boolean => {
  const [definition] = variableOf(context, identifier)?.defs ?? []
  const handler = definition?.node
  if (definition?.type !== "Parameter" || !isFunctionNode(handler)) {
    return false
  }
  const [first] = handler.params
  const call = handler.parent
  return (
    first?.type === "Identifier" &&
    first.name === identifier.name &&
    call.type === "CallExpression" &&
    call.arguments.at(-1) === handler &&
    isEffectMember(context, call.callee, "Effect", CAUSE_HANDLERS)
  )
}

/** A `Cause` written so syntax shows it: a `Cause.*` constructor call, or a cause handler's parameter. */
const isSyntacticCause = (
  context: Context,
  argument: ESTree.Expression
): boolean => {
  const value = unwrapExpression(argument)
  if (value.type === "CallExpression") {
    return effectRef(context, value.callee)?.module === "Cause"
  }
  return value.type === "Identifier" && isCauseParameter(context, value)
}

const causeArguments = (
  file: TsrsFile,
  candidates: ReadonlyArray<ESTree.Node>
): ReadonlyArray<boolean> => {
  const types = file.typesOf(candidates)
  const typed = types.filter((type) => type !== undefined)
  const brands = file.batch(
    typed.map((type) => type.getProperty.gen(CAUSE_BRAND))
  )
  const branded = new Set(
    typed.filter((_type, index) => brands[index] !== undefined)
  )
  return types.map((type) => type !== undefined && branded.has(type))
}

export const preferStructuredLogData: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require `Effect.log*` to take one fixed message, with values attached through `Effect.annotateLogs` instead of extra arguments, interpolation or `JSON.stringify`.",
    },
    schema: [],
    messages: {
      stringifiedLogData:
        'Do not serialize log values with `JSON.stringify`. Write a fixed message with the values as annotations: `Effect.log("msg").pipe(Effect.annotateLogs({ … }))`.',
      extraLogArgument:
        'Move this value into an annotation: `Effect.log("msg").pipe(Effect.annotateLogs({ … }))`. Extra `Effect.log*` arguments turn a structured logger\'s `message` into an array; only a `Cause` belongs there.',
      dynamicMessage:
        'Do not interpolate values into the log message. Write a fixed message with the values as annotations: `Effect.log("msg").pipe(Effect.annotateLogs({ … }))`.',
    },
  },
  createOnce(context) {
    let extraArguments: Array<ESTree.Expression> = []
    return {
      before() {
        extraArguments = []
        return context.sourceCode.text.includes("log")
      },
      CallExpression(node) {
        if (!isLogCall(context, node)) {
          return
        }
        for (const [index, argument] of node.arguments.entries()) {
          if (argument.type === "SpreadElement") {
            continue
          }
          if (isJsonStringify(context, argument)) {
            context.report({ node: argument, messageId: "stringifiedLogData" })
          } else if (index > 0) {
            if (!isSyntacticCause(context, argument)) {
              extraArguments.push(argument)
            }
          } else if (isDynamicMessage(argument)) {
            context.report({ node: argument, messageId: "dynamicMessage" })
          }
        }
      },
      "Program:exit"() {
        if (extraArguments.length === 0) {
          return
        }
        const causes = tsrsServices(context)?.run((file) =>
          causeArguments(file, extraArguments)
        )
        for (const [index, argument] of extraArguments.entries()) {
          if (causes?.[index] !== true) {
            context.report({ node: argument, messageId: "extraLogArgument" })
          }
        }
      },
    }
  },
})
