import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  isFunctionNode,
  propertyNamed,
  returnedExpression,
  unwrapExpression,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { resolveConst } from "../internal/bindings.ts"
import {
  ignoresFirstParameter,
  referencedEffectMember,
} from "../internal/references.ts"

const IGNORES: ReadonlySet<string> = new Set(["ignore", "ignoreCause"])
const CATCH_ALL_HANDLERS: ReadonlySet<string> = new Set([
  "Effect.catch",
  "Effect.catchCause",
  "Stream.catch",
  "Stream.catchCause",
])
const SILENT_VALUES: ReadonlySet<string> = new Set([
  "Effect.void",
  "Effect.succeedNone",
  "Stream.empty",
])
const SUCCEED: ReadonlySet<string> = new Set([
  "Effect.succeed",
  "Stream.succeed",
])
/** The argument index from which a call's arguments run as finalizers. */
const FINALIZER_FROM: ReadonlyMap<string, number> = new Map([
  ["Effect.addFinalizer", 0],
  ["Effect.acquireRelease", 1],
  ["Effect.acquireUseRelease", 2],
  ["Scope.addFinalizer", 1],
  ["Scope.addFinalizerExit", 1],
])
/** Combinators whose last argument is the finalizer, in both the data-first and the pipeable form. */
const LAST_ARGUMENT_FINALIZERS: ReadonlySet<string> = new Set([
  "Effect.ensuring",
  "Effect.onExit",
  "Effect.onError",
  "Effect.onInterrupt",
])

const qualifiedEffectName = (
  context: Context,
  node: ESTree.Node
): string | undefined => {
  const ref = effectRef(context, node)
  return ref === undefined ? undefined : `${ref.module}.${ref.member}`
}

const isPlaceholderValue = (node: ESTree.Node | undefined): boolean => {
  if (node === undefined) {
    return true
  }
  const value = unwrapExpression(node)
  switch (value.type) {
    case "Literal":
      return true
    case "Identifier":
      return value.name === "undefined"
    case "UnaryExpression":
      return value.operator === "void"
    case "ArrayExpression":
      return value.elements.length === 0
    case "ObjectExpression":
      return value.properties.length === 0
    default:
      return false
  }
}

const isSilentSuccess = (
  context: Context,
  node: ESTree.Node | undefined
): boolean => {
  if (node === undefined) {
    return false
  }
  if (node.type !== "CallExpression") {
    return SILENT_VALUES.has(qualifiedEffectName(context, node) ?? "")
  }
  return (
    SUCCEED.has(qualifiedEffectName(context, node.callee) ?? "") &&
    node.arguments.length <= 1 &&
    isPlaceholderValue(node.arguments[0])
  )
}

/** A lazy fallback that yields a placeholder: `() => null`, `() => []`, `() => {}`. */
const returnsPlaceholder = (fn: FunctionNode): boolean => {
  if (fn.body?.type === "BlockStatement" && fn.body.body.length === 0) {
    return true
  }
  const returned = returnedExpression(fn)
  return returned !== undefined && isPlaceholderValue(returned)
}

// why: Effect logs an ignored failure only for a truthy `log`; a value the rule cannot read counts as logging.
const logsFailure = (value: ESTree.Node | undefined): boolean => {
  if (value === undefined) {
    return false
  }
  const unwrapped = unwrapExpression(value)
  return !(
    (unwrapped.type === "Literal" && unwrapped.value === false) ||
    (unwrapped.type === "Identifier" && unwrapped.name === "undefined") ||
    (unwrapped.type === "UnaryExpression" && unwrapped.operator === "void")
  )
}

const isFinalizerArgument = (
  context: Context,
  call: ESTree.CallExpression,
  argument: ESTree.Node
): boolean => {
  const name = qualifiedEffectName(context, call.callee)
  if (name === undefined) {
    return false
  }
  const callArguments: ReadonlyArray<ESTree.Node> = call.arguments
  const index = callArguments.indexOf(argument)
  if (index === -1) {
    return false
  }
  if (LAST_ARGUMENT_FINALIZERS.has(name)) {
    return index === call.arguments.length - 1
  }
  const from = FINALIZER_FROM.get(name)
  return from !== undefined && index >= from
}

const isInsideFinalizer = (context: Context, node: ESTree.Node): boolean => {
  let child = node
  for (let current = node.parent; current !== null; current = current.parent) {
    if (
      current.type === "CallExpression" &&
      isFinalizerArgument(context, current, child)
    ) {
      return true
    }
    child = current
  }
  return false
}

export const noSwallowedFailure: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow dropping an Effect failure without a trace: a bare `Effect.ignore`, a catch-all handler that returns a placeholder, or a placeholder `Effect.orElseSucceed`.",
    },
    schema: [],
    messages: {
      silentIgnore:
        'Handle the failure, or log it as you drop it: `Effect.ignore({ log: "Warn", message: "<why dropping it is safe>" })`. A bare ignore drops it without a trace.',
      silentCatch:
        'Name the failure you expect with `catchTag` when a fallback is intended, or log what you drop with `Effect.ignore({ log: "Warn", message: "…" })`: this handler swaps every failure for a placeholder.',
      orElseSucceed:
        "Name the failure you expect with `catchTag` and return the fallback there: this `Effect.orElseSucceed` swaps every failure for a placeholder value.",
    },
  },
  createOnce(context) {
    const reportIgnore = (node: ESTree.Node): void => {
      const ref = referencedEffectMember(context, node)
      if (
        ref?.module !== "Effect" ||
        !IGNORES.has(ref.member) ||
        isInsideFinalizer(context, node)
      ) {
        return
      }
      const { parent } = node
      const call =
        parent?.type === "CallExpression" && parent.callee === node
          ? parent
          : undefined
      const logged =
        call?.arguments.some((argument) =>
          logsFailure(
            propertyNamed(resolveConst(context, argument), "log")?.value
          )
        ) ?? false
      if (!logged) {
        context.report({ node: call ?? node, messageId: "silentIgnore" })
      }
    }
    return {
      Identifier: reportIgnore,
      MemberExpression: reportIgnore,
      CallExpression(node) {
        const name = qualifiedEffectName(context, node.callee)
        const handler = node.arguments.at(-1)
        if (
          name === undefined ||
          !isFunctionNode(handler) ||
          isInsideFinalizer(context, node)
        ) {
          return
        }
        if (name === "Effect.orElseSucceed") {
          if (returnsPlaceholder(handler)) {
            context.report({ node: handler, messageId: "orElseSucceed" })
          }
          return
        }
        if (
          CATCH_ALL_HANDLERS.has(name) &&
          ignoresFirstParameter(context, handler) &&
          isSilentSuccess(context, returnedExpression(handler))
        ) {
          context.report({ node: handler, messageId: "silentCatch" })
        }
      },
    }
  },
})
