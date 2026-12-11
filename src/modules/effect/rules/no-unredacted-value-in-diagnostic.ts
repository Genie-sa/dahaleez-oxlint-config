import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  isFunctionNode,
  staticMemberName,
  staticString,
  unwrapChain,
  unwrapExpression,
} from "../../../lib/ast.ts"
import {
  effectFactorySuperclass,
  effectRef,
  isEffectMember,
} from "../../../lib/effect-imports.ts"
import {
  constInitializerOf,
  isGlobalNamed,
  variableOf,
} from "../../../lib/scope.ts"

const REDACTED_VALUE = new Set(["value"])

/** Sinks whose every argument is diagnostic data. */
const EFFECT_SINKS = new Set([
  "annotateCurrentSpan",
  "annotateLogsScoped",
  "die",
  "fail",
  "log",
  "logDebug",
  "logError",
  "logFatal",
  "logInfo",
  "logTrace",
  "logWarning",
  "makeSpan",
  "makeSpanScoped",
  "useSpan",
])

/** Dual sinks whose first argument is the wrapped Effect when it is not a string: `annotateLogs(self, values)`, `withSpan(self, name)`. */
const DUAL_EFFECT_SINKS = new Set([
  "annotateLogs",
  "annotateSpans",
  "withSpan",
  "withSpanScoped",
])
const DUAL_LAYER_SINKS = new Set(["withSpan"])
const DUAL_STREAM_SINKS = new Set(["withSpan"])
const LAYER_SINKS = new Set(["span"])
const LOG_WITH_LEVEL = new Set(["logWithLevel"])
const FN = new Set(["fn"])

const CONSOLE_SINKS = new Set([
  "assert",
  "debug",
  "dir",
  "error",
  "info",
  "log",
  "table",
  "trace",
  "warn",
])

const ERROR_FACTORIES: ReadonlyArray<readonly [string, string]> = [
  ["Schema", "TaggedError"],
  ["Schema", "Error"],
]
const DATA_ERRORS = new Set(["Error"])
const DATA_TAGGED_ERRORS = new Set(["TaggedError"])

const isStringLike = (node: ESTree.Node): boolean => {
  const value = unwrapExpression(node)
  return (
    staticString(value) !== undefined ||
    value.type === "TemplateLiteral" ||
    (value.type === "BinaryExpression" && value.operator === "+")
  )
}

const isConsoleSink = (
  context: Context,
  callee: ESTree.Expression
): boolean => {
  const member = unwrapChain(callee)
  const method = staticMemberName(member)
  return (
    member.type === "MemberExpression" &&
    method !== undefined &&
    CONSOLE_SINKS.has(method) &&
    isGlobalNamed(context, member.object, "console")
  )
}

/** A class that is an `Error`: extends the global `Error`, `Data.Error`, `Data.TaggedError(…)`, `Schema.TaggedError<…>()(…)`, or another such same-file class. */
const isErrorClass = (
  context: Context,
  node: ESTree.Class,
  seen: ReadonlySet<ESTree.Node>
): boolean => {
  const { superClass } = node
  if (superClass === null || seen.has(node)) {
    return false
  }
  if (
    isGlobalNamed(context, superClass, "Error") ||
    isEffectMember(context, superClass, "Data", DATA_ERRORS) ||
    (superClass.type === "CallExpression" &&
      isEffectMember(context, superClass.callee, "Data", DATA_TAGGED_ERRORS)) ||
    ERROR_FACTORIES.some(
      ([module, member]) =>
        effectFactorySuperclass(context, node, module, member) !== undefined
    )
  ) {
    return true
  }
  return (
    superClass.type === "Identifier" &&
    isErrorConstructor(context, superClass, new Set([...seen, node]))
  )
}

const isErrorConstructor = (
  context: Context,
  callee: ESTree.Node,
  seen: ReadonlySet<ESTree.Node> = new Set()
): boolean => {
  if (isGlobalNamed(context, callee, "Error")) {
    return true
  }
  if (callee.type !== "Identifier") {
    return false
  }
  const [definition] = variableOf(context, callee)?.defs ?? []
  const declaration = definition?.node
  return (
    definition?.type === "ClassName" &&
    (declaration?.type === "ClassDeclaration" ||
      declaration?.type === "ClassExpression") &&
    isErrorClass(context, declaration, seen)
  )
}

const isDualSink = (context: Context, callee: ESTree.Node): boolean =>
  isEffectMember(context, callee, "Effect", DUAL_EFFECT_SINKS) ||
  isEffectMember(context, callee, "Layer", DUAL_LAYER_SINKS) ||
  isEffectMember(context, callee, "Stream", DUAL_STREAM_SINKS)

const isWholeCallSink = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const { callee } = call
  const [first] = call.arguments
  return (
    isEffectMember(context, callee, "Effect", EFFECT_SINKS) ||
    isEffectMember(context, callee, "Layer", LAYER_SINKS) ||
    effectRef(context, callee)?.module === "Console" ||
    (isEffectMember(context, callee, "Effect", FN) &&
      first !== undefined &&
      !isFunctionNode(first)) ||
    (callee.type === "CallExpression" &&
      isEffectMember(context, callee.callee, "Effect", LOG_WITH_LEVEL)) ||
    isConsoleSink(context, callee) ||
    isErrorConstructor(context, callee)
  )
}

/** Whether `argument` of `node` lands in a log, span, failure or `Error`. */
const isSinkArgument = (
  context: Context,
  node: ESTree.Node,
  argument: ESTree.Node
): boolean => {
  if (node.type === "NewExpression") {
    return (
      node.arguments.some((candidate) => candidate === argument) &&
      isErrorConstructor(context, node.callee)
    )
  }
  if (node.type !== "CallExpression" || node.callee === argument) {
    return false
  }
  if (isDualSink(context, node.callee)) {
    const [first] = node.arguments
    return argument !== first || isStringLike(first)
  }
  return isWholeCallSink(context, node)
}

// why: a function inside the sink's arguments runs later, outside the sink, so the walk stops at the first function.
const insideDiagnosticSink = (context: Context, node: ESTree.Node): boolean => {
  let child: ESTree.Node = node
  for (
    let current: ESTree.Node | null = node.parent;
    current !== null && !isFunctionNode(current);
    current = current.parent
  ) {
    if (isSinkArgument(context, current, child)) {
      return true
    }
    child = current
  }
  return false
}

const constReads = (
  context: Context,
  value: ESTree.CallExpression
): ReadonlyArray<ESTree.Node> => {
  const { parent } = value
  if (parent.type !== "VariableDeclarator" || parent.id.type !== "Identifier") {
    return []
  }
  const variable = variableOf(context, parent.id)
  return variable !== undefined && constInitializerOf(variable) === value
    ? variable.references
        .filter((reference) => !reference.init)
        .map((reference) => reference.identifier)
    : []
}

export const noUnredactedValueInDiagnostic: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow `Redacted.value` inside logs, span names and annotations, failures and `Error` constructors.",
    },
    schema: [],
    messages: {
      unredactedValue:
        "Pass the `Redacted` itself; it renders as `<redacted>`. Call `Redacted.value` only at the trusted boundary that sends the secret, never inside a log, a span, a failure or an `Error`.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("Redacted")
      },
      CallExpression(node) {
        if (!isEffectMember(context, node.callee, "Redacted", REDACTED_VALUE)) {
          return
        }
        for (const read of [node, ...constReads(context, node)]) {
          if (insideDiagnosticSink(context, read)) {
            context.report({ node: read, messageId: "unredactedValue" })
          }
        }
      },
    }
  },
})
