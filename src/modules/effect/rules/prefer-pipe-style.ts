import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { effectRef } from "../../../lib/effect-imports.ts"
import { isPipeFunction, isPipeMethodCall } from "../internal/layers-pipe.ts"

/** Only transformations with a known data-first signature belong here. Constructors and overloaded option bags don't count as steps. */
const DUAL: ReadonlySet<string> = new Set([
  "Array.map",
  "Array.filter",
  "Array.flatMap",
  "Array.filterMap",
  "Array.match",
  "Option.map",
  "Option.flatMap",
  "Option.filter",
  "Option.match",
  "Option.getOrElse",
  "Result.map",
  "Result.flatMap",
  "Result.mapError",
  "Result.match",
  "Result.getOrElse",
  "Effect.map",
  "Effect.flatMap",
  "Effect.mapError",
  "Effect.match",
  "Effect.andThen",
  "Effect.tap",
  "Stream.map",
  "Stream.filter",
])

const UNARY: ReadonlySet<string> = new Set([
  "Array.getSomes",
  "Option.toArray",
  "Option.getOrNull",
  "Option.getOrUndefined",
  "Result.getOrNull",
  "Result.getOrUndefined",
  "Effect.fromResult",
  "Stream.runHead",
])

const transform = (
  context: Context,
  node: ESTree.Node,
  piped: boolean
): string | undefined => {
  const call = node.type === "CallExpression" ? node : undefined
  const ref = effectRef(context, call?.callee ?? node)
  if (
    ref === undefined ||
    call?.arguments.some((arg) => arg.type === "SpreadElement") === true
  ) {
    return undefined
  }
  const name = `${ref.module}.${ref.member}`
  if (UNARY.has(name)) {
    return (piped ? call === undefined : call?.arguments.length === 1)
      ? name
      : undefined
  }
  return DUAL.has(name) && call?.arguments.length === (piped ? 1 : 2)
    ? name
    : undefined
}

const isPipe = (context: Context, call: ESTree.CallExpression): boolean =>
  isPipeMethodCall(call) || isPipeFunction(context, call.callee)

const continuesPipeline = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const { parent } = call
  if (parent.type === "MemberExpression" && parent.object === call) {
    return isPipeMethodCall(parent.parent)
  }
  return (
    parent.type === "CallExpression" &&
    parent.arguments[0] === call &&
    (isPipeFunction(context, parent.callee) ||
      transform(context, parent, false) !== undefined)
  )
}

const singleStep = (
  context: Context,
  call: ESTree.CallExpression
): { readonly source: ESTree.Node; readonly name: string } | undefined => {
  const [first, second] = call.arguments
  const method = call.arguments.length === 1 && isPipeMethodCall(call)
  if (
    !method &&
    (call.arguments.length !== 2 || !isPipeFunction(context, call.callee))
  ) {
    return undefined
  }
  const source = method ? call.callee.object : first
  const step = method ? first : second
  if (
    source === undefined ||
    source.type === "SpreadElement" ||
    step === undefined ||
    source.loc.start.line !== source.loc.end.line ||
    (source.type === "CallExpression" && isPipe(context, source))
  ) {
    return undefined
  }
  const name = transform(context, step, true)
  return name === undefined ? undefined : { name, source }
}

export const preferPipeStyle: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Prefer a direct call for one Effect transformation on a single-line value and a pipe for nested transformations.",
    },
    schema: [],
    messages: {
      direct:
        "Call `{{name}}` with the value first instead of piping it through a single step.",
      pipe: "Start with the input and put these transformations in one `pipe` in execution order.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("effect"),
      CallExpression(node) {
        const step = singleStep(context, node)
        const input = step?.source ?? node.arguments[0]
        const nested =
          input?.type === "CallExpression" &&
          transform(context, input, false) !== undefined &&
          (step !== undefined || transform(context, node, false) !== undefined)
        if (
          (!nested && step === undefined) ||
          continuesPipeline(context, node)
        ) {
          return
        }
        if (nested) {
          context.report({ node, messageId: "pipe" })
        } else if (step !== undefined) {
          context.report({
            node,
            messageId: "direct",
            data: { name: step.name },
          })
        }
      },
    }
  },
})
