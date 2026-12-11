import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { isFunctionNode, propertyNamed, walk } from "../../../lib/ast.ts"
import {
  classifySource,
  effectRef,
  isEffectMember,
  isEffectModule,
} from "../../../lib/effect-imports.ts"
import { effectGenerator } from "../internal/effect-fn.ts"
import {
  isPipeFunction,
  isPipeMethodCall,
  stepRef,
  steps,
} from "../internal/layers-pipe.ts"
import { consumedStream, isRunToEnd } from "../internal/stream-bound.ts"

const LAYER_CONSTRUCTORS: ReadonlySet<string> = new Set([
  "effect",
  "effectDiscard",
  "effectContext",
])
const LAYER_EFFECT: ReadonlySet<string> = new Set(["effect"])
const ENDLESS_EFFECTS: ReadonlySet<string> = new Set(["forever", "never"])
const UNBOUNDED_SCHEDULES: ReadonlySet<string> = new Set([
  "forever",
  "spaced",
  "fixed",
  "cron",
  "windowed",
])
// why: `recurs`, `once` and `during` are constructors, so `upTo` is the one pipeable bound of an Effect 4 schedule.
const SCHEDULE_BOUNDS: ReadonlySet<string> = new Set(["upTo"])
const REPEAT_BOUNDS: ReadonlyArray<string> = ["times", "while", "until"]
const FORKS: ReadonlySet<string> = new Set([
  "forkScoped",
  "forkChild",
  "forkIn",
  "forkDetach",
])
const FIBER_RUN_MODULES: ReadonlySet<string> = new Set([
  "FiberSet",
  "FiberMap",
  "FiberHandle",
])

const isUnboundedSchedule = (
  context: Context,
  schedule: ESTree.Node | undefined
): boolean => {
  if (schedule === undefined) {
    return false
  }
  const [source, ...modifiers] = steps(context, schedule)
  const ref = source === undefined ? undefined : stepRef(context, source)
  return (
    ref?.module === "Schedule" &&
    UNBOUNDED_SCHEDULES.has(ref.member) &&
    !modifiers.some(
      (modifier) =>
        modifier.type === "CallExpression" &&
        isEffectMember(context, modifier.callee, "Schedule", SCHEDULE_BOUNDS)
    )
  )
}

/** `Effect.repeat(schedule)` or `Effect.repeat({ schedule })` with an unbounded schedule and no `times`, `while` or `until`. */
const isUnboundedRepeat = (
  context: Context,
  repeat: ESTree.CallExpression
): boolean => {
  const last = repeat.arguments.at(-1)
  if (last?.type !== "ObjectExpression") {
    return isUnboundedSchedule(context, last)
  }
  return (
    REPEAT_BOUNDS.every((bound) => propertyNamed(last, bound) === undefined) &&
    isUnboundedSchedule(context, propertyNamed(last, "schedule")?.value)
  )
}

const isBlockingStep = (
  context: Context,
  step: ESTree.Node,
  before: ReadonlyArray<ESTree.Node>
): boolean => {
  const ref = stepRef(context, step)
  if (ref?.module === "Stream") {
    return isRunToEnd(
      context,
      ref.member,
      consumedStream(context, step, before)
    )
  }
  if (ref?.module !== "Effect") {
    return false
  }
  return (
    ENDLESS_EFFECTS.has(ref.member) ||
    (ref.member === "repeat" &&
      step.type === "CallExpression" &&
      isUnboundedRepeat(context, step))
  )
}

const isForkStep = (context: Context, step: ESTree.Node): boolean => {
  const ref = stepRef(context, step)
  return (
    (ref?.module === "Effect" && FORKS.has(ref.member)) ||
    (ref !== undefined &&
      FIBER_RUN_MODULES.has(ref.module) &&
      ref.member === "run")
  )
}

/** Blocking when the last step that never completes is not followed by a fork into a scope. */
const blocks = (context: Context, expression: ESTree.Node): boolean => {
  const all = steps(context, expression)
  let blocking = false
  for (const [index, step] of all.entries()) {
    if (isBlockingStep(context, step, all.slice(0, index))) {
      blocking = true
    } else if (isForkStep(context, step)) {
      blocking = false
    }
  }
  return blocking
}

/** The effect a layer builds from: `Layer.effect(Tag, x)`, `Layer.effect(Tag)(x)`, `Layer.effectDiscard(x)`, `Layer.effectContext(x)`. */
const acquisitionOf = (
  context: Context,
  call: ESTree.CallExpression
): ESTree.Node | undefined => {
  const { callee } = call
  const [first, second] = call.arguments
  if (
    callee.type === "CallExpression" &&
    callee.arguments.length === 1 &&
    isEffectMember(context, callee.callee, "Layer", LAYER_EFFECT)
  ) {
    return first
  }
  const ref = effectRef(context, callee)
  if (ref?.module !== "Layer" || !LAYER_CONSTRUCTORS.has(ref.member)) {
    return undefined
  }
  return ref.member === "effect" ? second : first
}

/** The generator of `Effect.gen(…)`, or of an invoked `Effect.fn` body, heading a pipeline that does not fork it. */
const acquisitionGenerator = (
  context: Context,
  acquisition: ESTree.Node
): ESTree.Function | undefined => {
  const [source, ...rest] = steps(context, acquisition)
  if (
    source?.type !== "CallExpression" ||
    rest.some((step) => isForkStep(context, step))
  ) {
    return undefined
  }
  const { callee } = source
  return (
    effectGenerator(context, source) ??
    (callee.type === "CallExpression"
      ? effectGenerator(context, callee)
      : undefined)
  )
}

const isStatementYield = (node: ESTree.YieldExpression): boolean => {
  const { parent } = node
  return (
    parent.type === "ExpressionStatement" ||
    parent.type === "ReturnStatement" ||
    (parent.type === "VariableDeclarator" && parent.init === node)
  )
}

/** Every `yield* x` the generator runs as a statement, however deep in its blocks, outside nested functions. */
const statementYields = (
  generator: ESTree.Function
): ReadonlyArray<ESTree.Expression> => {
  const found: Array<ESTree.Expression> = []
  if (generator.body === null) {
    return found
  }
  walk(generator.body, (node) => {
    if (isFunctionNode(node)) {
      return false
    }
    if (
      node.type === "YieldExpression" &&
      node.delegate &&
      node.argument !== null &&
      isStatementYield(node)
    ) {
      found.push(node.argument)
    }
    return true
  })
  return found
}

/** The source text that names the Effect module in this file: `Effect`, `Fx` (`{ Effect as Fx }`) or `E.Effect` (`* as E`). */
const effectModuleText = (
  context: Context,
  program: ESTree.Program
): string | undefined => {
  for (const statement of program.body) {
    if (statement.type !== "ImportDeclaration") {
      continue
    }
    for (const { local, type } of statement.specifiers) {
      if (isEffectModule(context, local, "Effect")) {
        return local.name
      }
      if (
        type === "ImportNamespaceSpecifier" &&
        statement.importKind !== "type" &&
        classifySource(statement.source.value)?.kind === "barrel" &&
        statement.source.value === "effect"
      ) {
        return `${local.name}.Effect`
      }
    }
  }
  return undefined
}

const pipeArguments = (
  context: Context,
  node: ESTree.Node
): ReadonlyArray<ESTree.Node> | undefined => {
  if (isPipeMethodCall(node)) {
    return node.arguments
  }
  return node.type === "CallExpression" && isPipeFunction(context, node.callee)
    ? node.arguments.slice(1)
    : undefined
}

export const noBlockingLayerAcquisition: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow layer acquisition that never completes: endless loops, unbounded repeats and stream consumers run inline instead of forked into the layer scope.",
    },
    hasSuggestions: true,
    schema: [],
    messages: {
      blocking:
        "Layer construction must complete. Fork this long-running work into the layer scope (`….pipe(Effect.forkScoped)`) or run it with `FiberSet.run`.",
      forkScoped: "Fork it into the layer scope with `Effect.forkScoped`.",
    },
  },
  createOnce(context) {
    const report = (expression: ESTree.Node): void => {
      const effect = effectModuleText(context, context.sourceCode.ast)
      const piped = pipeArguments(context, expression)
      const lastPiped = piped?.at(-1)
      const alreadyForks =
        piped?.some((step) => isForkStep(context, step)) === true
      context.report({
        node: expression,
        messageId: "blocking",
        suggest:
          effect === undefined || alreadyForks
            ? []
            : [
                {
                  messageId: "forkScoped",
                  fix: (fixer) =>
                    lastPiped === undefined
                      ? fixer.replaceText(
                          expression,
                          `${effect}.forkScoped(${context.sourceCode.getText(expression)})`
                        )
                      : fixer.insertTextAfter(
                          lastPiped,
                          `, ${effect}.forkScoped`
                        ),
                },
              ],
      })
    }

    return {
      before() {
        return context.sourceCode.text.includes("Layer")
      },
      CallExpression(node) {
        const acquisition = acquisitionOf(context, node)
        if (acquisition === undefined) {
          return
        }
        if (blocks(context, acquisition)) {
          report(acquisition)
          return
        }
        const generator = acquisitionGenerator(context, acquisition)
        if (generator === undefined) {
          return
        }
        for (const yielded of statementYields(generator)) {
          if (blocks(context, yielded)) {
            report(yielded)
          }
        }
      },
    }
  },
})
