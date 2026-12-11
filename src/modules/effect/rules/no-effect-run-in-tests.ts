import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  isFunctionNode,
  memberName,
  staticMemberName,
  staticString,
} from "../../../lib/ast.ts"
import {
  classifySource,
  isEffectMember,
  isEffectModule,
} from "../../../lib/effect-imports.ts"
import { importOf } from "../../../lib/imports.ts"
import { constInitializer, variableOf } from "../../../lib/scope.ts"
import { resolveConst } from "../internal/bindings.ts"
import { referencedEffectMember } from "../internal/references.ts"
import { importsTestRunner } from "../internal/test-files.ts"

const RUNNERS: ReadonlySet<string> = new Set([
  "runCallback",
  "runCallbackWith",
  "runFork",
  "runForkWith",
  "runPromise",
  "runPromiseExit",
  "runPromiseExitWith",
  "runPromiseWith",
  "runSync",
  "runSyncExit",
  "runSyncExitWith",
  "runSyncWith",
])
const MAKE: ReadonlySet<string> = new Set(["make"])

/** The member a key reads: `.runPromise`, `["runPromise"]`, or `[key]` with `const key = "runPromise"`. */
const memberKey = (
  context: Context,
  node: ESTree.MemberExpression
): string | undefined =>
  node.computed
    ? staticString(resolveConst(context, node.property))
    : memberName(node)

const rootOf = (node: ESTree.Node): ESTree.Node =>
  node.type === "MemberExpression" ? rootOf(node.object) : node

const isStubValue = (node: ESTree.Node | undefined): boolean =>
  node?.type === "ObjectExpression" ||
  node?.type === "ClassExpression" ||
  isFunctionNode(node)

/**
 * A receiver that can hold a runtime: anything but a same-file object, class
 * or function, or a binding imported from Effect other than the `Effect`
 * module (which has its own branch).
 */
const mayHoldRuntime = (context: Context, receiver: ESTree.Node): boolean => {
  const root = rootOf(receiver)
  if (root.type !== "Identifier") {
    return true
  }
  const binding = importOf(context, root)
  if (binding !== undefined) {
    return classifySource(binding.source) === undefined
  }
  const [definition] = variableOf(context, root)?.defs ?? []
  if (definition?.type === "ClassName" || definition?.type === "FunctionName") {
    return false
  }
  return !isStubValue(constInitializer(context, root))
}

const receiverName = (node: ESTree.Node): string =>
  node.type === "Identifier" ? node.name : (staticMemberName(node) ?? "runtime")

export const noEffectRunInTests: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow running Effects by hand in tests with `Effect.run*`, a runtime's `run*` or `ManagedRuntime.make`.",
    },
    schema: [],
    messages: {
      manualRun:
        "Return the Effect from `it.effect(…)`, or share services with `it.layer(layer)(…)` from `@effect/vitest`, instead of running it by hand with `{{runner}}`.",
    },
  },
  createOnce(context) {
    const report = (node: ESTree.Node, runner: string) => {
      context.report({ node, messageId: "manualRun", data: { runner } })
    }
    return {
      before() {
        const { ast, text } = context.sourceCode
        return (
          (text.includes("run") || text.includes("Runtime")) &&
          importsTestRunner(ast)
        )
      },
      Identifier(node) {
        const ref = referencedEffectMember(context, node)
        if (
          (ref?.module === "Effect" && RUNNERS.has(ref.member)) ||
          (ref?.module === "ManagedRuntime" && MAKE.has(ref.member))
        ) {
          report(node, `${ref.module}.${ref.member}`)
        }
      },
      MemberExpression(node) {
        if (isEffectMember(context, node, "ManagedRuntime", MAKE)) {
          report(node, "ManagedRuntime.make")
          return
        }
        const key = memberKey(context, node)
        if (key === undefined || !RUNNERS.has(key)) {
          return
        }
        if (isEffectModule(context, node.object, "Effect")) {
          report(node, `Effect.${key}`)
        } else if (mayHoldRuntime(context, node.object)) {
          report(node, `${receiverName(node.object)}.${key}`)
        }
      },
    }
  },
})
