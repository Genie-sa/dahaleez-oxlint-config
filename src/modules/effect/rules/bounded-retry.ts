import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import {
  isFunctionNode,
  propertyNamed,
  returnedExpression,
  staticMemberName,
  unwrapExpression,
} from "../../../lib/ast.ts"
import { effectRef, isEffectMember } from "../../../lib/effect-imports.ts"
import { constInitializer, variableOf } from "../../../lib/scope.ts"
import { firstParameterVariables } from "../internal/references.ts"

const RETRY = new Set(["retry"])
const UNBOUNDED_SCHEDULES: ReadonlySet<string> = new Set([
  "cron",
  "exponential",
  "fibonacci",
  "fixed",
  "forever",
  "spaced",
  "windowed",
])
const BOUNDING_SCHEDULES: ReadonlySet<string> = new Set([
  "during",
  "duration",
  "once",
  "recurs",
  "upTo",
])
const SEQUENCES: ReadonlySet<string> = new Set(["concat", "concatResult"])

interface Evidence {
  readonly bounded: boolean
  readonly unbounded: boolean
  readonly opaque: boolean
}

const NONE: Evidence = { bounded: false, unbounded: false, opaque: false }
const BOUNDED: Evidence = { ...NONE, bounded: true }
const UNBOUNDED: Evidence = { ...NONE, unbounded: true }
const OPAQUE: Evidence = { ...NONE, opaque: true }

const merge = (parts: ReadonlyArray<Evidence>): Evidence => ({
  bounded: parts.some((part) => part.bounded),
  unbounded: parts.some((part) => part.unbounded),
  opaque: parts.some((part) => part.opaque),
})

/**
 * `max` recurs while every operand recurs, so one bounded operand bounds it;
 * `min` recurs while any does, so it needs every operand bounded. A sequence
 * (`concat`) ends only when each operand does, as `min` does.
 */
const combine = (
  member: "max" | "min",
  operands: ReadonlyArray<Evidence>
): Evidence => {
  const bounded = operands.filter((operand) => operand.bounded)
  const unknown = operands.filter(
    (operand) => !operand.bounded && operand.opaque
  )
  const unbounded = operands.filter(
    (operand) => !operand.bounded && !operand.opaque && operand.unbounded
  )
  if (member === "max") {
    if (bounded.length > 0) {
      return BOUNDED
    }
    return unknown.length > 0 ? OPAQUE : merge(unbounded)
  }
  if (unbounded.length > 0) {
    return UNBOUNDED
  }
  if (unknown.length > 0) {
    return OPAQUE
  }
  return bounded.length === operands.length ? BOUNDED : NONE
}

const scheduleMember = (
  context: Context,
  node: ESTree.Node
): string | undefined => {
  const ref = effectRef(context, node)
  return ref?.module === "Schedule" ? ref.member : undefined
}

const memberEvidence = (member: string): Evidence | undefined => {
  if (UNBOUNDED_SCHEDULES.has(member)) {
    return UNBOUNDED
  }
  return BOUNDING_SCHEDULES.has(member) ? BOUNDED : undefined
}

interface Scan {
  readonly context: Context
  /** The `$` of a `($) => $(schedule)` policy, whose call returns its argument. */
  readonly builder: Variable | undefined
  readonly seen: Set<ESTree.Node>
}

const isBuilderCall = (scan: Scan, node: ESTree.CallExpression): boolean =>
  scan.builder !== undefined &&
  node.callee.type === "Identifier" &&
  variableOf(scan.context, node.callee) === scan.builder

const sequencedOperand = (
  context: Context,
  stage: ESTree.Node
): ESTree.Node | undefined => {
  const step = unwrapExpression(stage)
  if (step.type !== "CallExpression") {
    return undefined
  }
  const [operand, ...rest] = step.arguments
  return SEQUENCES.has(scheduleMember(context, step.callee) ?? "") &&
    operand !== undefined &&
    rest.length === 0
    ? operand
    : undefined
}

const inspect = (scan: Scan, child: ESTree.Node | null): Evidence =>
  child === null || child.type === "SpreadElement"
    ? OPAQUE
    : evidenceOf(scan, child)

const constructorEvidence = (
  scan: Scan,
  call: ESTree.CallExpression,
  member: string
): Evidence | undefined => {
  if (member === "max" || member === "min") {
    const [operands] = call.arguments
    return operands?.type === "ArrayExpression"
      ? combine(
          member,
          operands.elements.map((operand) => inspect(scan, operand))
        )
      : OPAQUE
  }
  if (SEQUENCES.has(member)) {
    return call.arguments.length === 2
      ? combine(
          "min",
          call.arguments.map((operand) => inspect(scan, operand))
        )
      : OPAQUE
  }
  return memberEvidence(member)
}

const pipeEvidence = (
  scan: Scan,
  call: ESTree.CallExpression,
  source: ESTree.Node
): Evidence =>
  call.arguments.reduce(
    (piped, stage) => {
      const appended = sequencedOperand(scan.context, stage)
      return appended === undefined
        ? merge([piped, inspect(scan, stage)])
        : combine("min", [piped, inspect(scan, appended)])
    },
    inspect(scan, source)
  )

const callEvidence = (scan: Scan, call: ESTree.CallExpression): Evidence => {
  if (isBuilderCall(scan, call)) {
    const [schedule] = call.arguments
    return schedule === undefined ? OPAQUE : inspect(scan, schedule)
  }
  const member = scheduleMember(scan.context, call.callee)
  const constructed =
    member === undefined ? undefined : constructorEvidence(scan, call, member)
  if (constructed !== undefined) {
    return constructed
  }
  // why: stages apply in order, so a bound before a `concat` stage does not bound the schedule it appends.
  if (
    call.callee.type === "MemberExpression" &&
    staticMemberName(call.callee) === "pipe"
  ) {
    return pipeEvidence(scan, call, call.callee.object)
  }
  return merge([
    inspect(scan, call.callee),
    ...call.arguments.map((argument) => inspect(scan, argument)),
  ])
}

const referenceEvidence = (
  scan: Scan,
  node: Extract<ESTree.Node, { type: "Identifier" | "MemberExpression" }>
): Evidence => {
  const member = scheduleMember(scan.context, node)
  if (member !== undefined) {
    return memberEvidence(member) ?? NONE
  }
  if (node.type === "MemberExpression") {
    return staticMemberName(node) === "pipe"
      ? inspect(scan, node.object)
      : OPAQUE
  }
  const initializer = constInitializer(scan.context, node)
  return initializer === undefined ? OPAQUE : inspect(scan, initializer)
}

const evidenceOf = (scan: Scan, input: ESTree.Node): Evidence => {
  const node = unwrapExpression(input)
  if (scan.seen.has(node)) {
    return NONE
  }
  scan.seen.add(node)
  switch (node.type) {
    case "Literal":
    case "TemplateLiteral":
    case "ArrowFunctionExpression":
    case "FunctionExpression":
      return NONE
    case "ArrayExpression":
      return merge(node.elements.map((element) => inspect(scan, element)))
    case "CallExpression":
      return callEvidence(scan, node)
    case "Identifier":
    case "MemberExpression":
      return referenceEvidence(scan, node)
    default:
      return OPAQUE
  }
}

interface Policy {
  readonly schedule: ESTree.Node | "forever"
  readonly builder: Variable | undefined
}

/**
 * The schedule a policy runs: the options' `schedule` (`Schedule.forever`
 * when absent), the schedule a builder returns, or the policy itself.
 * `undefined` when `times` bounds it or the policy is out of sight.
 */
const scheduleOf = (
  context: Context,
  input: ESTree.Node
): Policy | undefined => {
  let policy = unwrapExpression(input)
  if (policy.type === "Identifier") {
    policy = unwrapExpression(constInitializer(context, policy) ?? policy)
  }
  if (isFunctionNode(policy)) {
    const returned = returnedExpression(policy)
    return returned === undefined
      ? undefined
      : {
          schedule: returned,
          builder:
            policy.params[0]?.type === "Identifier"
              ? firstParameterVariables(context, policy)[0]
              : undefined,
        }
  }
  if (policy.type !== "ObjectExpression") {
    return { schedule: policy, builder: undefined }
  }
  if (
    policy.properties.some((property) => property.type === "SpreadElement") ||
    propertyNamed(policy, "times") !== undefined
  ) {
    return undefined
  }
  return {
    schedule: propertyNamed(policy, "schedule")?.value ?? "forever",
    builder: undefined,
  }
}

export const boundedRetry: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Require every `Effect.retry` policy to be bounded by a count or a duration.",
    },
    schema: [],
    messages: {
      unbounded:
        "Bound this retry with `times`, `Schedule.recurs(n)`, `Schedule.upTo` or `Schedule.during`; a `while` or `until` predicate alone is not a bound, so a permanently failing call retries forever.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        if (!isEffectMember(context, node.callee, "Effect", RETRY)) {
          return
        }
        const policy =
          node.arguments.length >= 2 ? node.arguments[1] : node.arguments[0]
        if (policy === undefined || policy.type === "SpreadElement") {
          return
        }
        const classified = scheduleOf(context, policy)
        if (classified === undefined) {
          return
        }
        const { schedule, builder } = classified
        const evidence =
          schedule === "forever"
            ? UNBOUNDED
            : evidenceOf({ context, builder, seen: new Set() }, schedule)
        if (evidence.unbounded && !evidence.bounded && !evidence.opaque) {
          context.report({ node: policy, messageId: "unbounded" })
        }
      },
    }
  },
})
