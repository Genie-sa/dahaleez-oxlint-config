import type { Context, ESTree } from "@oxlint/plugins"

import { unwrapExpression } from "../../../lib/ast.ts"
import { effectRef, isEffectMember } from "../../../lib/effect-imports.ts"
import { resolveConst } from "./bindings.ts"

const NANOS_PER_UNIT: ReadonlyMap<string, number> = new Map([
  ["nano", 1],
  ["micro", 1e3],
  ["milli", 1e6],
  ["second", 1e9],
  ["minute", 60e9],
  ["hour", 3600e9],
  ["day", 86_400e9],
  ["week", 604_800e9],
])
const NANOS_PER_MILLI = 1e6
const DURATION_STRING =
  /^(\S+) (nano|micro|milli|second|minute|hour|day|week)s?$/u
const INFINITY = new Set(["infinity"])

const atLeastOneNano = (nanos: number): boolean =>
  !Number.isNaN(nanos) && nanos >= 1

const literalNanos = (value: unknown): boolean => {
  if (typeof value === "number") {
    return atLeastOneNano(value * NANOS_PER_MILLI)
  }
  if (typeof value === "bigint") {
    return value > 0n
  }
  if (typeof value !== "string") {
    return false
  }
  if (value === "Infinity") {
    return true
  }
  const match = DURATION_STRING.exec(value)
  const unit = match?.[2]
  const perUnit = unit === undefined ? undefined : NANOS_PER_UNIT.get(unit)
  return (
    match?.[1] !== undefined &&
    perUnit !== undefined &&
    atLeastOneNano(Number(match[1]) * perUnit)
  )
}

/**
 * A `Duration.Input` proven to be at least one nanosecond: a positive
 * literal (`5`, `1n`, `"1.5 seconds"`, `"Infinity"`), `Duration.infinity`, or
 * `Duration.<unit>(positive literal)`. A zero or computed duration is not
 * proven to suspend.
 */
export const isPositiveDuration = (
  context: Context,
  input: ESTree.Node
): boolean => {
  const node = unwrapExpression(resolveConst(context, input))
  if (node.type === "Literal") {
    return literalNanos(node.value)
  }
  if (node.type !== "CallExpression") {
    return isEffectMember(context, node, "Duration", INFINITY)
  }
  const ref = effectRef(context, node.callee)
  const perUnit =
    ref?.module === "Duration"
      ? NANOS_PER_UNIT.get(ref.member.replace(/s$/u, ""))
      : undefined
  const [amount] = node.arguments
  if (perUnit === undefined || amount === undefined) {
    return false
  }
  const value = unwrapExpression(amount)
  if (value.type !== "Literal") {
    return false
  }
  if (typeof value.value === "bigint") {
    return value.value > 0n
  }
  return (
    typeof value.value === "number" && atLeastOneNano(value.value * perUnit)
  )
}
