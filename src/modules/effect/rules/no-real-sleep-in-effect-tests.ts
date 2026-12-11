import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import {
  ancestors,
  contains,
  isFunctionNode,
  staticMemberName,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { effectRef, isEffectMember } from "../../../lib/effect-imports.ts"
import { importedMember } from "../../../lib/imports.ts"
import { variableOf } from "../../../lib/scope.ts"

type TestKind = "effect" | "live"

interface TimedCall {
  readonly node: ESTree.CallExpression
  /** Inside `TestClock.withLive(…)`, so it waits in real time even in `it.effect`. */
  readonly live: boolean
}

interface TestBody {
  readonly kind: TestKind
  readonly timed: Array<TimedCall>
  drivesClock: boolean
}

const VITEST: ReadonlySet<string> = new Set(["@effect/vitest"])
const TEST_MODIFIERS: ReadonlySet<string> = new Set([
  "each",
  "fails",
  "only",
  "prop",
  "runIf",
  "skip",
  "skipIf",
])
const TIMED: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  [
    "Effect",
    new Set(["sleep", "delay", "timeout", "timeoutOption", "timeoutOrElse"]),
  ],
  [
    "Stream",
    new Set([
      "tick",
      "timeout",
      "timeoutOrElse",
      "debounce",
      "throttle",
      "throttleEffect",
      "groupedWithin",
      "aggregateWithin",
    ]),
  ],
  [
    "Schedule",
    new Set([
      "spaced",
      "fixed",
      "exponential",
      "fibonacci",
      "windowed",
      "cron",
      "during",
    ]),
  ],
])
const CLOCK_DRIVERS: ReadonlySet<string> = new Set([
  "adjust",
  "setTime",
  "testClockWith",
])
const WITH_LIVE: ReadonlySet<string> = new Set(["withLive"])

const isVitestExport = (
  context: Context,
  node: ESTree.Node,
  name: string
): boolean => importedMember(context, node, VITEST) === name

/** `it` from `@effect/vitest`, or the `it` that `layer(L)(…)` or `it.layer(L)(…)` hands its suite. */
const isEffectIt = (context: Context, node: ESTree.Node): boolean => {
  if (isVitestExport(context, node, "it")) {
    return true
  }
  if (node.type !== "Identifier") {
    return false
  }
  const [definition] = variableOf(context, node)?.defs ?? []
  const suite = definition?.node.parent
  return (
    definition?.type === "Parameter" &&
    suite?.type === "CallExpression" &&
    suite.arguments.some((argument) => argument === definition.node) &&
    suite.callee.type === "CallExpression" &&
    isLayerFactory(context, suite.callee.callee)
  )
}

const isLayerFactory = (context: Context, node: ESTree.Node): boolean =>
  isVitestExport(context, node, "layer") ||
  (node.type === "MemberExpression" &&
    staticMemberName(node) === "layer" &&
    isEffectIt(context, node.object))

/** `effect` or `live` when `call` registers a test: `it.effect(…)`, `it.live.skip(…)`, `it.effect.each(rows)(…)`. */
const testKind = (
  context: Context,
  call: ESTree.CallExpression
): TestKind | undefined => {
  let callee: ESTree.Node = call.callee
  for (;;) {
    if (callee.type === "CallExpression") {
      callee = callee.callee
    } else if (
      callee.type === "MemberExpression" &&
      TEST_MODIFIERS.has(staticMemberName(callee) ?? "")
    ) {
      callee = callee.object
    } else {
      break
    }
  }
  const kind = staticMemberName(callee)
  return (kind === "effect" || kind === "live") &&
    callee.type === "MemberExpression" &&
    isEffectIt(context, callee.object)
    ? kind
    : undefined
}

/** The variable a function is bound to: `function body() {}` or `const body = () => …`. */
const boundVariable = (
  context: Context,
  fn: FunctionNode
): Variable | undefined => {
  if (fn.type === "FunctionDeclaration" && fn.id !== null) {
    const name = fn.id.name
    return context.sourceCode
      .getDeclaredVariables(fn)
      .find((variable) => variable.name === name)
  }
  const { parent } = fn
  return parent.type === "VariableDeclarator" &&
    parent.init === fn &&
    parent.id.type === "Identifier"
    ? context.sourceCode.getDeclaredVariables(parent)[0]
    : undefined
}

const passedTo = (
  call: ESTree.Node | null,
  argument: ESTree.Node
): call is ESTree.CallExpression =>
  call?.type === "CallExpression" &&
  call.arguments.some((candidate) => candidate === argument)

/** The kind of test a function is the body of, passed inline or by name. */
const bodyKind = (context: Context, fn: FunctionNode): TestKind | undefined => {
  if (passedTo(fn.parent, fn)) {
    return testKind(context, fn.parent)
  }
  for (const reference of boundVariable(context, fn)?.references ?? []) {
    const { identifier } = reference
    const call = identifier.parent
    const kind = passedTo(call, identifier)
      ? testKind(context, call)
      : undefined
    if (kind !== undefined) {
      return kind
    }
  }
  return undefined
}

export const noRealSleepInEffectTests: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow sleeps, timeouts and timed schedules in `@effect/vitest` tests that do not drive `TestClock`.",
    },
    schema: [
      {
        type: "object",
        properties: {
          allowLive: {
            type: "boolean",
            description:
              "Allow timed calls in `it.live` bodies and inside `TestClock.withLive(…)`.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      testClockHang:
        "Time does not pass in `it.effect`: fork the timed effect, move time with `TestClock.adjust(…)`, then join the fiber.",
      liveSleep:
        "Replace the real wait: run the test with `it.effect` and move time with `TestClock.adjust(…)`, or synchronize with a `Deferred`, `Queue` or `Latch`.",
    },
  },
  createOnce(context) {
    let allowLive = false
    const bodies = new Map<FunctionNode, TestBody | null>()

    const bodyOf = (fn: FunctionNode): TestBody | null => {
      const known = bodies.get(fn)
      if (known !== undefined) {
        return known
      }
      const kind = bodyKind(context, fn)
      const body =
        kind === undefined ? null : { kind, timed: [], drivesClock: false }
      bodies.set(fn, body)
      return body
    }

    const enclosingBody = (node: ESTree.Node): TestBody | undefined => {
      for (const ancestor of ancestors(node)) {
        const body = isFunctionNode(ancestor) ? bodyOf(ancestor) : null
        if (body !== null) {
          return body
        }
      }
      return undefined
    }

    const insideWithLive = (node: ESTree.Node): boolean => {
      for (const ancestor of ancestors(node)) {
        if (
          ancestor.type === "CallExpression" &&
          isEffectMember(context, ancestor.callee, "TestClock", WITH_LIVE) &&
          ancestor.arguments.some((argument) => contains(argument, node))
        ) {
          return true
        }
      }
      return false
    }

    return {
      before() {
        const [options] = context.options
        allowLive =
          typeof options === "object" &&
          options !== null &&
          !Array.isArray(options) &&
          options["allowLive"] === true
        bodies.clear()
        return context.sourceCode.text.includes("@effect/vitest")
      },
      CallExpression(node) {
        const ref = effectRef(context, node.callee)
        if (ref === undefined) {
          return
        }
        const drivesClock =
          ref.module === "TestClock" && CLOCK_DRIVERS.has(ref.member)
        const timed = TIMED.get(ref.module)?.has(ref.member) === true
        const body = drivesClock || timed ? enclosingBody(node) : undefined
        if (body === undefined) {
          return
        }
        if (drivesClock) {
          body.drivesClock = true
        } else {
          body.timed.push({ node, live: insideWithLive(node) })
        }
      },
      "Program:exit"() {
        for (const body of bodies.values()) {
          for (const { node, live } of body?.timed ?? []) {
            const realTime = body?.kind === "live" || live
            if (realTime ? allowLive : body?.drivesClock === true) {
              continue
            }
            context.report({
              node,
              messageId: realTime ? "liveSleep" : "testClockHang",
            })
          }
        }
      },
    }
  },
})
