import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { propertiesNamed } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { resolveConst } from "../internal/bindings.ts"

/** What a command's options tell the rule; `unknown` is a value it cannot see, such as a parameter or a call result. */
type Options = "named" | "missing" | "unknown"

const isMake = (context: Context, node: ESTree.Node): boolean => {
  const ref = effectRef(context, node)
  return ref?.module === "ChildProcess" && ref.member === "make"
}

const optionsOf = (context: Context, expression: ESTree.Node): Options => {
  const value = resolveConst(context, expression)
  if (value.type !== "ObjectExpression") {
    return "unknown"
  }
  if (propertiesNamed(value, "forceKillAfter").length > 0) {
    return "named"
  }
  let found: Options = "missing"
  for (const property of value.properties) {
    if (property.type === "SpreadElement") {
      const spread = optionsOf(context, property.argument)
      if (spread === "named") {
        return "named"
      }
      if (spread === "unknown") {
        found = "unknown"
      }
    }
  }
  return found
}

/** `make(options)` of the options-then-template form, else the argument after the command and its argument array. */
const callOptions = (
  context: Context,
  node: ESTree.CallExpression
): Options => {
  const [first, second, third] = node.arguments
  if (first === undefined || first.type === "SpreadElement") {
    return "unknown"
  }
  const isTag =
    node.parent.type === "TaggedTemplateExpression" && node.parent.tag === node
  if (isTag || resolveConst(context, first).type === "ObjectExpression") {
    return optionsOf(context, first)
  }
  if (node.arguments.some((argument) => argument.type === "SpreadElement")) {
    return "unknown"
  }
  if (second === undefined) {
    return "missing"
  }
  const secondValue = resolveConst(context, second)
  if (secondValue.type === "ObjectExpression") {
    return optionsOf(context, second)
  }
  if (third !== undefined) {
    return optionsOf(context, third)
  }
  return secondValue.type === "ArrayExpression" ? "missing" : "unknown"
}

export const requireForceKillAfter: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require `forceKillAfter` in the options of every `ChildProcess.make` command.",
    },
    schema: [],
    messages: {
      missingForceKillAfter:
        'Name `forceKillAfter` in the command options, such as `forceKillAfter: "5 seconds"`. Without it, on interrupt or timeout the spawner sends SIGTERM, waits 1 s, then waits for exit with no bound, so a child that ignores SIGTERM holds its scope open forever.',
      templateForm:
        'The bare template form of `ChildProcess.make` cannot carry `forceKillAfter`. Write ``make({ forceKillAfter: "5 seconds" })`cmd` ``.',
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (
          isMake(context, node.callee) &&
          callOptions(context, node) === "missing"
        ) {
          context.report({ node, messageId: "missingForceKillAfter" })
        }
      },
      TaggedTemplateExpression(node) {
        if (isMake(context, node.tag)) {
          context.report({ node, messageId: "templateForm" })
        }
      },
    }
  },
})
