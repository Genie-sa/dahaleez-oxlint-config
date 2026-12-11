import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  isFunctionNode,
  propertyNamed,
  returnedExpression,
} from "../../../lib/ast.ts"
import {
  effectRef,
  isEffectMember,
  isEffectModule,
} from "../../../lib/effect-imports.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"

const IDENTITY = new Set(["identity"])

const handler = (
  options: ESTree.ObjectExpression,
  name: string
): ESTree.Node | undefined => {
  const property = propertyNamed(options, name)
  return property?.kind === "init" ? property.value : undefined
}

const simpleReturn = (fn: ESTree.Node): ESTree.Node | undefined =>
  isFunctionNode(fn) && !fn.async && !fn.generator
    ? returnedExpression(fn)
    : undefined

const forwards = (
  fn: ESTree.Node,
  value: ESTree.Node | null | undefined
): boolean => {
  if (!isFunctionNode(fn) || fn.params.length !== 1) {
    return false
  }
  const [parameter] = fn.params
  return (
    parameter?.type === "Identifier" &&
    value?.type === "Identifier" &&
    value.name === parameter.name
  )
}

const effectWrapper = (
  context: Context,
  fn: ESTree.Node,
  member: string
): "direct" | "mapped" | undefined => {
  const result = simpleReturn(fn)
  const call = result?.type === "CallExpression" ? result : undefined
  const ref = effectRef(context, call?.callee ?? fn)
  if (ref?.module !== "Effect" || ref.member !== member) {
    return undefined
  }
  if (call === undefined) {
    return "direct"
  }
  const [input] = call.arguments
  if (call.arguments.length !== 1 || input?.type === "SpreadElement") {
    return undefined
  }
  return forwards(fn, input) ? "direct" : "mapped"
}

const unwrap = (
  context: Context,
  module: string,
  empty: ESTree.Node,
  present: ESTree.Node
): string | undefined => {
  const fallback = simpleReturn(empty)
  const result = simpleReturn(present)
  if (
    fallback === undefined ||
    !isFunctionNode(empty) ||
    empty.params.some((p) => p.type !== "Identifier")
  ) {
    return undefined
  }
  const conversion = (
    value: ESTree.Node | null | undefined,
    method: string
  ): string | undefined => {
    if (
      forwards(present, value) ||
      isEffectModule(context, present, "identity") ||
      isEffectMember(context, present, "Function", IDENTITY)
    ) {
      return `${module}.${method}`
    }
    const projection =
      value?.type === "MemberExpression" && forwards(present, value.object)
    const transform =
      value?.type === "CallExpression" &&
      value.arguments.length === 1 &&
      forwards(present, value.arguments[0])
    return projection || transform
      ? `pipe(…, ${module}.map(…), ${module}.${method})`
      : undefined
  }

  if (
    module === "Option" &&
    fallback.type === "ArrayExpression" &&
    fallback.elements.length === 0 &&
    result?.type === "ArrayExpression" &&
    result.elements.length === 1
  ) {
    return conversion(result.elements[0], "toArray")
  }
  if (fallback.type === "Literal" && fallback.value === null) {
    return conversion(result, "getOrNull")
  }
  return isGlobalNamed(context, fallback, "undefined")
    ? conversion(result, "getOrUndefined")
    : undefined
}

const replacementFor = (
  context: Context,
  module: string,
  options: ESTree.ObjectExpression
): string | undefined => {
  const empty = handler(options, module === "Option" ? "onNone" : "onFailure")
  const present = handler(options, module === "Option" ? "onSome" : "onSuccess")
  if (empty === undefined || present === undefined) {
    return undefined
  }
  if (
    module === "Result" &&
    effectWrapper(context, present, "succeed") === "direct"
  ) {
    const failure = effectWrapper(context, empty, "fail")
    if (failure !== undefined) {
      return failure === "direct"
        ? "Effect.fromResult"
        : "pipe(…, Result.mapError(…), Effect.fromResult)"
    }
  }
  return unwrap(context, module, empty, present)
}

export const preferNamedCombinators: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Prefer named Option and Result conversions to matches that unwrap a value or lift a Result into Effect.",
    },
    schema: [],
    messages: {
      named:
        "Use `{{replacement}}` in place of this match. It already handles both branches.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("effect"),
      CallExpression(node) {
        const options = node.arguments.at(-1)
        if (
          options?.type !== "ObjectExpression" ||
          options.properties.length !== 2
        ) {
          return
        }
        const ref = effectRef(context, node.callee)
        if (
          ref?.member !== "match" ||
          (ref.module !== "Option" && ref.module !== "Result")
        ) {
          return
        }
        const replacement = replacementFor(context, ref.module, options)
        if (replacement !== undefined) {
          context.report({ node, messageId: "named", data: { replacement } })
        }
      },
    }
  },
})
