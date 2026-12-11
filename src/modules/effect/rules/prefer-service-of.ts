import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  calleePath,
  isFunctionNode,
  unwrapExpression,
  walk,
} from "../../../lib/ast.ts"
import { effectRef, isEffectMember } from "../../../lib/effect-imports.ts"
import { pipeline } from "../internal/layers-pipe.ts"

const LAYER_IMPLEMENTATIONS: ReadonlySet<string> = new Set([
  "succeed",
  "sync",
  "effect",
])
const SUCCEED: ReadonlySet<string> = new Set(["succeed"])
const GEN: ReadonlySet<string> = new Set(["gen"])

/** Every object literal a function returns, from its expression body or any `return` outside nested functions. */
const returnedObjects = (
  node: ESTree.Node | undefined
): ReadonlyArray<ESTree.ObjectExpression> => {
  if (!isFunctionNode(node) || node.body === null) {
    return []
  }
  const body = unwrapExpression(node.body)
  if (body.type === "ObjectExpression") {
    return [body]
  }
  const found: Array<ESTree.ObjectExpression> = []
  walk(body, (current) => {
    if (isFunctionNode(current)) {
      return false
    }
    const argument =
      current.type === "ReturnStatement" && current.argument !== null
        ? unwrapExpression(current.argument)
        : undefined
    if (argument?.type === "ObjectExpression") {
      found.push(argument)
    }
    return true
  })
  return found
}

interface LayerCall {
  readonly member: string
  readonly service: ESTree.Node
  readonly implementation: ESTree.Node
}

/** `Layer.succeed(Tag, impl)`, or the curried `Layer.succeed(Tag)(impl)`; likewise `sync` and `effect`. */
const layerCall = (
  context: Context,
  call: ESTree.CallExpression
): LayerCall | undefined => {
  const { callee } = call
  if (callee.type === "CallExpression") {
    const ref = effectRef(context, callee.callee)
    const [service, ...rest] = callee.arguments
    const [implementation] = call.arguments
    return ref?.module === "Layer" &&
      LAYER_IMPLEMENTATIONS.has(ref.member) &&
      service !== undefined &&
      rest.length === 0 &&
      implementation !== undefined
      ? { member: ref.member, service, implementation }
      : undefined
  }
  const ref = effectRef(context, callee)
  const [service, implementation] = call.arguments
  return ref?.module === "Layer" &&
    LAYER_IMPLEMENTATIONS.has(ref.member) &&
    service !== undefined &&
    implementation !== undefined
    ? { member: ref.member, service, implementation }
    : undefined
}

const implementationObjects = (
  context: Context,
  { member, implementation }: LayerCall
): ReadonlyArray<ESTree.ObjectExpression> => {
  const value = unwrapExpression(implementation)
  if (member === "succeed") {
    return value.type === "ObjectExpression" ? [value] : []
  }
  if (member === "sync") {
    return returnedObjects(value)
  }
  const [source] = pipeline(context, value)
  if (source?.type !== "CallExpression") {
    return []
  }
  const [first] = source.arguments
  if (isEffectMember(context, source.callee, "Effect", SUCCEED)) {
    const object = first === undefined ? undefined : unwrapExpression(first)
    return object?.type === "ObjectExpression" ? [object] : []
  }
  return isEffectMember(context, source.callee, "Effect", GEN)
    ? returnedObjects(source.arguments.at(-1))
    : []
}

/** The source text naming the service tag: `Jobs`, `Services.Jobs` or `this`. */
const serviceText = (
  context: Context,
  service: ESTree.Node
): string | undefined => {
  const node = unwrapExpression(service)
  if (node.type === "ThisExpression") {
    return "this"
  }
  return calleePath(node) === undefined
    ? undefined
    : context.sourceCode.getText(node)
}

export const preferServiceOf: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Require an inline layer implementation to be built with `Service.of({...})`, so it is checked against the service shape.",
    },
    hasSuggestions: true,
    schema: [],
    messages: {
      serviceOf:
        "Wrap this implementation in `{{service}}.of({...})` so it stays checked against the service interface.",
      wrapInOf: "Wrap the object in `{{service}}.of(…)`.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return context.sourceCode.text.includes("Layer")
      },
      CallExpression(node) {
        const call = layerCall(context, node)
        const service =
          call === undefined ? undefined : serviceText(context, call.service)
        if (call === undefined || service === undefined) {
          return
        }
        for (const object of implementationObjects(context, call)) {
          context.report({
            node: object,
            messageId: "serviceOf",
            data: { service },
            suggest: [
              {
                messageId: "wrapInOf",
                data: { service },
                fix: (fixer) =>
                  fixer.replaceText(
                    object,
                    `${service}.of(${context.sourceCode.getText(object)})`
                  ),
              },
            ],
          })
        }
      },
    }
  },
})
