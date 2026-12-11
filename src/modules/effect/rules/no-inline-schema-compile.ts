import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule, Variable } from "@oxlint/plugins"

import {
  contains,
  nearestFunction,
  staticMemberName,
  unwrapExpression,
} from "../../../lib/ast.ts"
import type { FunctionNode } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import type { EffectRef } from "../../../lib/effect-imports.ts"
import {
  constInitializerOf,
  isReassigned,
  variableOf,
} from "../../../lib/scope.ts"
import { schemaAdapter } from "../internal/tagged-schema-codecs.ts"

const SCHEMA_METHODS = new Set(["annotate", "annotateKey", "check", "pipe"])
const LITERAL_TYPES = new Set(["bigint", "boolean", "number", "string"])
const STABLE_SCOPES = new Set(["module", "global"])

interface ClosedSchemaScan {
  readonly context: Context
  readonly seen: ReadonlySet<Variable>
}

const plainEffectRef = (
  context: Context,
  expression: ESTree.Node
): EffectRef | undefined => {
  const node = unwrapExpression(expression)
  // why: an optional chain may skip the call, so it does not keep the schema's identity.
  return node.type === "ChainExpression" ||
    (node.type === "MemberExpression" && node.optional)
    ? undefined
    : effectRef(context, node)
}

const isSchemaMember = (context: Context, expression: ESTree.Node): boolean =>
  plainEffectRef(context, expression)?.module === "Schema"

const isLiteralValue = (node: ESTree.Node): boolean => {
  if (node.type === "Literal") {
    return node.value === null || LITERAL_TYPES.has(typeof node.value)
  }
  if (node.type === "TemplateLiteral") {
    return node.expressions.length === 0
  }
  if (
    node.type !== "UnaryExpression" ||
    (node.operator !== "+" && node.operator !== "-")
  ) {
    return false
  }
  const argument = unwrapExpression(node.argument)
  return argument.type === "Literal" && typeof argument.value === "number"
}

const isStaticStructProperty = (
  property: ESTree.ObjectProperty | ESTree.ObjectMethodProperty
): boolean =>
  !property.computed &&
  property.kind === "init" &&
  !property.method &&
  (property.key.type === "Identifier" ||
    (property.key.type === "Literal" &&
      (typeof property.key.value === "number" ||
        typeof property.key.value === "string")))

/** A binding whose value is the same on every call: a never-reassigned module-level binding, or a `const` whose initializer is closed. */
const isClosedReference = (
  scan: ClosedSchemaScan,
  identifier: ESTree.Node & { readonly name: string }
): boolean => {
  const variable = variableOf(scan.context, identifier)
  if (
    variable === undefined ||
    variable.defs.length === 0 ||
    scan.seen.has(variable) ||
    isReassigned(variable)
  ) {
    return false
  }
  if (STABLE_SCOPES.has(variable.scope.type)) {
    return true
  }
  const initializer = constInitializerOf(variable)
  return (
    initializer !== undefined &&
    isClosedValue(
      { ...scan, seen: new Set([...scan.seen, variable]) },
      initializer
    )
  )
}

const isClosedMethodCall = (
  scan: ClosedSchemaScan,
  node: ESTree.CallExpression
): boolean => {
  const callee = unwrapExpression(node.callee)
  const method = staticMemberName(callee)
  return (
    callee.type === "MemberExpression" &&
    !callee.optional &&
    method !== undefined &&
    SCHEMA_METHODS.has(method) &&
    isClosedValue(scan, callee.object)
  )
}

/** A schema built only from literals, `Schema` members and stable bindings: the same schema on every call. */
const isClosedConstruction = (
  scan: ClosedSchemaScan,
  node: ESTree.CallExpression
): boolean =>
  !node.optional &&
  node.arguments.every(
    (argument) =>
      argument.type !== "SpreadElement" && isClosedValue(scan, argument)
  ) &&
  (isSchemaMember(scan.context, node.callee) || isClosedMethodCall(scan, node))

const isClosedValue = (
  scan: ClosedSchemaScan,
  expression: ESTree.Node
): boolean => {
  const node = unwrapExpression(expression)
  if (isLiteralValue(node) || isSchemaMember(scan.context, node)) {
    return true
  }
  switch (node.type) {
    case "ArrayExpression":
      return node.elements.every(
        (element) =>
          element !== null &&
          element.type !== "SpreadElement" &&
          isClosedValue(scan, element)
      )
    case "CallExpression":
      return isClosedConstruction(scan, node)
    case "Identifier":
      return isClosedReference(scan, node)
    case "ObjectExpression":
      return node.properties.every(
        (property) =>
          property.type === "Property" &&
          isStaticStructProperty(property) &&
          isClosedValue(scan, property.value)
      )
    default:
      return false
  }
}

/** The schema construction `node` spells inline or through a `const` declared inside `boundary`. */
const constructedSchema = (
  context: Context,
  node: ESTree.Node,
  boundary: FunctionNode
): ESTree.CallExpression | undefined => {
  const schema = unwrapExpression(node)
  if (schema.type === "CallExpression") {
    return schema
  }
  if (schema.type !== "Identifier") {
    return undefined
  }
  const variable = variableOf(context, schema)
  const initializer =
    variable === undefined || isReassigned(variable)
      ? undefined
      : constInitializerOf(variable)
  const local =
    initializer === undefined ? undefined : unwrapExpression(initializer)
  return local?.type === "CallExpression" && contains(boundary, local)
    ? local
    : undefined
}

interface AdapterMatch {
  readonly factory: ESTree.CallExpression
  readonly adapter: string
  readonly schema: ESTree.Expression
}

const matchAdapter = (
  context: Context,
  application: ESTree.CallExpression
): AdapterMatch | undefined => {
  const factory = unwrapExpression(application.callee)
  if (
    application.optional ||
    factory.type !== "CallExpression" ||
    factory.optional ||
    factory.arguments.length === 0 ||
    factory.arguments.length > 2 ||
    factory.arguments.some((argument) => argument.type === "SpreadElement")
  ) {
    return undefined
  }
  const [schema] = factory.arguments
  const adapter =
    plainEffectRef(context, factory.callee) === undefined
      ? undefined
      : schemaAdapter(context, factory.callee)
  return schema !== undefined &&
    schema.type !== "SpreadElement" &&
    adapter !== undefined
    ? { factory, adapter: adapter.member, schema }
    : undefined
}

export const noInlineSchemaCompile: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow building a schema and its decoder inside a function and applying it there; hoist both to module scope.",
    },
    schema: [],
    messages: {
      inlineSchemaCompile:
        "Hoist the schema and its `{{adapter}}` decoder to module scope and call the hoisted decoder here. Built inside a function, the schema gets a new identity on every call, so Effect cannot reuse the compiled parser.",
    },
  },
  createOnce(context) {
    return {
      CallExpression(node) {
        const match = matchAdapter(context, node)
        const boundary =
          match === undefined ? undefined : nearestFunction(match.factory)
        if (match === undefined || boundary === undefined) {
          return
        }
        const schema = constructedSchema(context, match.schema, boundary)
        if (
          schema !== undefined &&
          isClosedConstruction({ context, seen: new Set() }, schema)
        ) {
          context.report({
            node: match.factory,
            messageId: "inlineSchemaCompile",
            data: { adapter: match.adapter },
          })
        }
      },
    }
  },
})
