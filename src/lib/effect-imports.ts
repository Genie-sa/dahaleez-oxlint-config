import type { Context, ESTree } from "@oxlint/plugins"

import { memberName } from "./ast.ts"
import { importOf } from "./imports.ts"

type ImportSource =
  | { readonly kind: "barrel" }
  | { readonly kind: "moduleFile"; readonly module: string }
  | { readonly kind: "internal" }

type Resolved =
  | { readonly kind: "barrel" }
  | { readonly kind: "module"; readonly module: string }
  | {
      readonly kind: "member"
      readonly module: string
      readonly member: string
    }

/** Barrels whose named exports are functions (`it`, `layer`) rather than modules. */
const MEMBER_BARRELS: ReadonlySet<string> = new Set(["@effect/vitest"])

const MODULE_NAME = /^[A-Z]/

const packageRoot = (source: string): string | undefined => {
  if (source === "effect" || source.startsWith("effect/")) {
    return "effect"
  }
  return /^@effect\/[^/]+/.exec(source)?.[0]
}

/**
 * Where an import from Effect points. Effect 4 names module files in
 * PascalCase (`effect/Schema`, `effect/http/HttpClient`) and area barrels in
 * lowercase (`effect/http`, `effect/sql`), so the casing of the last segment
 * tells a module file from a barrel without a list that goes stale.
 */
export const classifySource = (source: string): ImportSource | undefined => {
  const root = packageRoot(source)
  if (root === undefined) {
    return undefined
  }
  if (source.includes("/internal/") || source.endsWith("/internal")) {
    return { kind: "internal" }
  }
  const last = source
    .slice(root.length)
    .split("/")
    .findLast((segment) => segment !== "")
  return last !== undefined && MODULE_NAME.test(last)
    ? { kind: "moduleFile", module: last }
    : { kind: "barrel" }
}

export const isEffectSource = (source: string): boolean =>
  classifySource(source) !== undefined

const bindingOf = (
  context: Context,
  identifier: ESTree.Node & { readonly name: string }
): Resolved | undefined => {
  const binding = importOf(context, identifier)
  if (
    binding === undefined ||
    binding.typeOnly ||
    binding.imported === "default"
  ) {
    return undefined
  }
  const source = classifySource(binding.source)
  if (source === undefined || source.kind === "internal") {
    return undefined
  }
  if (binding.imported === undefined && MEMBER_BARRELS.has(binding.source)) {
    return { kind: "module", module: binding.source }
  }
  if (binding.imported === undefined) {
    return source.kind === "barrel"
      ? { kind: "barrel" }
      : { kind: "module", module: source.module }
  }
  if (source.kind === "moduleFile") {
    return { kind: "member", module: source.module, member: binding.imported }
  }
  return MEMBER_BARRELS.has(binding.source)
    ? { kind: "member", module: binding.source, member: binding.imported }
    : { kind: "module", module: binding.imported }
}

const resolve = (context: Context, node: ESTree.Node): Resolved | undefined => {
  if (node.type === "ChainExpression") {
    return resolve(context, node.expression)
  }
  if (node.type === "Identifier") {
    return bindingOf(context, node)
  }
  if (node.type !== "MemberExpression") {
    return undefined
  }
  const property = memberName(node)
  const object = resolve(context, node.object)
  if (property === undefined || object === undefined) {
    return undefined
  }
  if (object.kind === "barrel") {
    return { kind: "module", module: property }
  }
  return object.kind === "module"
    ? { kind: "member", module: object.module, member: property }
    : undefined
}

export interface EffectRef {
  readonly module: string
  readonly member: string
}

/**
 * The Effect module member `node` names, however it was imported:
 * `Effect.gen`, `Effect["gen"]`, `Fx.gen` (`{ Effect as Fx }`), `E.Effect.gen`
 * (`* as E`) or `gen` (from `"effect/Effect"`). A shadowing local never
 * resolves. An alias held in a variable (`const run = Effect.runPromise`) is a
 * known false negative.
 */
export const effectRef = (
  context: Context,
  node: ESTree.Node
): EffectRef | undefined => {
  const resolved = resolve(context, node)
  return resolved?.kind === "member"
    ? { module: resolved.module, member: resolved.member }
    : undefined
}

export const isEffectMember = (
  context: Context,
  node: ESTree.Node,
  module: string,
  members: ReadonlySet<string>
): boolean => {
  const ref = effectRef(context, node)
  return ref?.module === module && members.has(ref.member)
}

/** `node` names the module itself: `Effect`, `Fx` (`{ Effect as Fx }`) or `E.Effect` (`* as E`). */
export const isEffectModule = (
  context: Context,
  node: ESTree.Node,
  module: string
): boolean => {
  const resolved = resolve(context, node)
  return resolved?.kind === "module" && resolved.module === module
}

/**
 * The tag call when `node` extends the curried factory `module.member`:
 * `Context.Service<Self, Shape>()("key")` or
 * `Schema.TaggedError<Self>()("Tag", fields)`.
 */
export const effectFactorySuperclass = (
  context: Context,
  node: ESTree.Class,
  module: string,
  member: string
): ESTree.CallExpression | undefined => {
  const { superClass } = node
  if (
    superClass?.type !== "CallExpression" ||
    superClass.callee.type !== "CallExpression"
  ) {
    return undefined
  }
  const factory = resolve(context, superClass.callee.callee)
  return factory?.kind === "member" &&
    factory.module === module &&
    factory.member === member
    ? superClass
    : undefined
}
