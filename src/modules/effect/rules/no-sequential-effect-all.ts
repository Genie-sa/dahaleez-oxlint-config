import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { propertiesNamed } from "../../../lib/ast.ts"
import { isEffectMember } from "../../../lib/effect-imports.ts"
import { resolveConst } from "../internal/bindings.ts"
import { isPipeFunction, isPipeMethodCall } from "../internal/layers-pipe.ts"

const ALL = new Set(["all"])
const AS_VOID = new Set(["asVoid"])

interface AllOptions {
  readonly sequential: boolean
  readonly discard: boolean
}

const lastValue = (
  context: Context,
  options: ESTree.ObjectExpression,
  name: string
): ESTree.Node | undefined => {
  const value = propertiesNamed(options, name).at(-1)?.value
  return value === undefined ? undefined : resolveConst(context, value)
}

const isLiteral = (
  node: ESTree.Node | undefined,
  expected: boolean | number
): boolean => node?.type === "Literal" && node.value === expected

/** What the options of `Effect.all` say, or `undefined` when they hide behind a value the rule cannot see. */
const allOptions = (
  context: Context,
  argument: ESTree.Node | undefined
): AllOptions | undefined => {
  if (argument === undefined) {
    return { sequential: true, discard: false }
  }
  const options = resolveConst(context, argument)
  if (
    options.type !== "ObjectExpression" ||
    options.properties.some((property) => property.type === "SpreadElement")
  ) {
    return undefined
  }
  const concurrency = lastValue(context, options, "concurrency")
  return {
    sequential: concurrency === undefined || isLiteral(concurrency, 1),
    discard: isLiteral(lastValue(context, options, "discard"), true),
  }
}

const isAsVoid = (context: Context, node: ESTree.Node): boolean =>
  isEffectMember(context, node, "Effect", AS_VOID)

/** The stages of every `.pipe(…)` chained onto `subject`: `subject.pipe(a).pipe(b)` yields `a`, then `b`. */
const chainedPipeStages = function* (
  subject: ESTree.Node
): Generator<ESTree.Node> {
  for (let current = subject; ;) {
    const member = current.parent
    const pipe = member?.parent
    if (
      member?.type !== "MemberExpression" ||
      member.object !== current ||
      pipe === null ||
      pipe === undefined ||
      !isPipeMethodCall(pipe) ||
      pipe.callee !== member
    ) {
      return
    }
    yield* pipe.arguments
    current = pipe
  }
}

/** `Effect.asVoid(all)`, `all.pipe(…, Effect.asVoid)` or `pipe(all, …, Effect.asVoid)`. */
const isDiscarded = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const { parent } = call
  if (parent.type === "CallExpression" && parent.arguments[0] === call) {
    return isPipeFunction(context, parent.callee)
      ? parent.arguments.some((stage) => isAsVoid(context, stage))
      : parent.arguments.length === 1 && isAsVoid(context, parent.callee)
  }
  return [...chainedPipeStages(call)].some((stage) => isAsVoid(context, stage))
}

export const noSequentialEffectAll: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow a sequential `Effect.all` over a fixed list whose results are discarded.",
    },
    schema: [],
    messages: {
      sequentialAll:
        "Sequence explicitly: `yield*` each effect in turn, or chain with `Effect.andThen`. Keep `Effect.all` for collecting values or bounded concurrency.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const [steps, argument] = node.arguments
        if (
          steps === undefined ||
          resolveConst(context, steps).type !== "ArrayExpression" ||
          !isEffectMember(context, node.callee, "Effect", ALL)
        ) {
          return
        }
        const options = allOptions(context, argument)
        if (
          options?.sequential === true &&
          (options.discard || isDiscarded(context, node))
        ) {
          context.report({ node, messageId: "sequentialAll" })
        }
      },
    }
  },
})
