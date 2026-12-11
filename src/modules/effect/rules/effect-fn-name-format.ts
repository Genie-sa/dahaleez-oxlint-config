import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  isFunctionNode,
  keyName,
  nearestFunction,
  staticMemberName,
  staticString,
} from "../../../lib/ast.ts"
import {
  effectFactorySuperclass,
  isEffectMember,
  isEffectSource,
} from "../../../lib/effect-imports.ts"
import { importOf } from "../../../lib/imports.ts"
import { variableOf } from "../../../lib/scope.ts"

const FN = new Set(["fn"])
const GEN = new Set(["gen"])
const EFFECT_MAKE_LAYERS = new Set(["effect"])
const SYNC_MAKE_LAYERS = new Set(["sync"])
const VALUE_LAYERS = new Set(["succeed"])
const NAME_FORMAT = /^[A-Z][A-Za-z0-9]*\.[a-z][A-Za-z0-9]*$|^[a-z][A-Za-z0-9]*$/

type ClassNode = ESTree.Class

/** The names a binding accepts, the preferred one first. */
type Expected = ReadonlyArray<string>

const enclosingClass = (node: ESTree.Node): ClassNode | undefined => {
  for (let current = node.parent; current !== null; current = current.parent) {
    if (
      current.type === "ClassDeclaration" ||
      current.type === "ClassExpression"
    ) {
      return current
    }
  }
  return undefined
}

const serviceName = (node: ESTree.Node): string | undefined => {
  if (node.type === "Identifier") {
    return node.name
  }
  return node.type === "ThisExpression"
    ? (enclosingClass(node)?.id?.name ?? undefined)
    : undefined
}

/** The service `Layer.<member>(X, value)` or `Layer.<member>(X)(value)` builds from `value`. */
const layerServiceOf = (
  context: Context,
  value: ESTree.Node,
  members: ReadonlySet<string>
): string | undefined => {
  const call = value.parent
  if (call?.type !== "CallExpression") {
    return undefined
  }
  if (
    call.arguments[1] === value &&
    isEffectMember(context, call.callee, "Layer", members)
  ) {
    const [service] = call.arguments
    return service === undefined ? undefined : serviceName(service)
  }
  const { callee } = call
  if (
    call.arguments.length === 1 &&
    call.arguments[0] === value &&
    callee.type === "CallExpression" &&
    callee.arguments.length === 1 &&
    isEffectMember(context, callee.callee, "Layer", members)
  ) {
    const [service] = callee.arguments
    return service === undefined ? undefined : serviceName(service)
  }
  return undefined
}

/** The service a make function builds: the generator of `Layer.effect(X, Effect.gen(…))` or the thunk of `Layer.sync(X, …)`. */
const serviceOfMake = (
  context: Context,
  make: ESTree.Node | undefined
): string | undefined => {
  if (make === undefined) {
    return undefined
  }
  const { parent } = make
  if (
    parent?.type === "CallExpression" &&
    parent.arguments.at(-1) === make &&
    isEffectMember(context, parent.callee, "Effect", GEN)
  ) {
    return layerServiceOf(context, parent, EFFECT_MAKE_LAYERS)
  }
  return layerServiceOf(context, make, SYNC_MAKE_LAYERS)
}

/** The service a value implements when a layer takes it: passed to `Layer.succeed(X, …)` or returned from a make. */
const serviceOfValue = (
  context: Context,
  value: ESTree.Node
): string | undefined => {
  const direct = layerServiceOf(context, value, VALUE_LAYERS)
  if (direct !== undefined) {
    return direct
  }
  const { parent } = value
  if (parent?.type === "ReturnStatement") {
    return serviceOfMake(context, nearestFunction(parent))
  }
  return isFunctionNode(parent) && parent.body === value
    ? serviceOfMake(context, parent)
    : undefined
}

const extendsContextService = (context: Context, node: ClassNode): boolean =>
  effectFactorySuperclass(context, node, "Context", "Service") !== undefined

type ServiceKind = "service" | "notService" | "unknown"

/**
 * Whether the receiver of `X.of(…)` is a `Context.Service` class: a same-file
 * class says so itself; a binding imported from another module is one, since
 * a service class is the usual `.of` receiver; anything else is unknown.
 */
const receiverKind = (context: Context, receiver: ESTree.Node): ServiceKind => {
  if (receiver.type === "ThisExpression") {
    const owner = enclosingClass(receiver)
    return owner !== undefined && extendsContextService(context, owner)
      ? "service"
      : "unknown"
  }
  if (receiver.type !== "Identifier") {
    return "unknown"
  }
  const [definition] = variableOf(context, receiver)?.defs ?? []
  if (definition?.type === "ClassName") {
    const declaration = definition.node
    return (declaration.type === "ClassDeclaration" ||
      declaration.type === "ClassExpression") &&
      extendsContextService(context, declaration)
      ? "service"
      : "notService"
  }
  const binding = importOf(context, receiver)
  if (binding === undefined) {
    return "unknown"
  }
  return isEffectSource(binding.source) ? "notService" : "service"
}

const expectedForObject = (
  context: Context,
  object: ESTree.ObjectExpression,
  key: string
): Expected => {
  const { parent } = object
  if (
    parent.type === "CallExpression" &&
    parent.arguments[0] === object &&
    parent.callee.type === "MemberExpression" &&
    staticMemberName(parent.callee) === "of"
  ) {
    const receiver = parent.callee.object
    const name = serviceName(receiver)
    const kind = receiverKind(context, receiver)
    if (name === undefined || kind === "notService") {
      return [key]
    }
    const qualified = `${name}.${key}`
    return kind === "service" || serviceOfValue(context, parent) === name
      ? [qualified]
      : [key, qualified]
  }
  const service = serviceOfValue(context, object)
  return service === undefined ? [key] : [`${service}.${key}`]
}

const expectedName = (context: Context, value: ESTree.Node): Expected => {
  const { parent } = value
  if (
    parent?.type === "VariableDeclarator" &&
    parent.init === value &&
    parent.id.type === "Identifier"
  ) {
    const service = serviceOfMake(context, nearestFunction(parent))
    return [
      service === undefined ? parent.id.name : `${service}.${parent.id.name}`,
    ]
  }
  if (
    parent?.type === "Property" &&
    parent.value === value &&
    parent.parent.type === "ObjectExpression"
  ) {
    const key = keyName(parent.key, parent.computed)
    return key === undefined
      ? []
      : expectedForObject(context, parent.parent, key)
  }
  if (parent?.type === "PropertyDefinition" && parent.value === value) {
    const key = keyName(parent.key, parent.computed)
    return key === undefined ? [] : [key]
  }
  return []
}

// why: `no-dynamic-span-name` owns templates and concatenations, so each dynamic name gets one finding.
const isDynamicSpanShape = (node: ESTree.Node): boolean =>
  (node.type === "TemplateLiteral" && node.expressions.length > 0) ||
  (node.type === "BinaryExpression" && node.operator === "+")

export const effectFnNameFormat: Rule = defineRule({
  meta: {
    type: "suggestion",
    fixable: "code",
    docs: {
      description:
        "Require every `Effect.fn` to carry a literal name that matches its binding: `functionName`, or `Service.method` inside a layer.",
    },
    schema: [],
    messages: {
      missingName:
        'Name the Effect.fn after its binding: `Effect.fn("{{expected}}")(…)`. The name becomes the span name.',
      mismatch:
        'Rename the Effect.fn to match its binding: `"{{expected}}"`, not `"{{actual}}"`.',
      format:
        "Name the Effect.fn `Service.method` or `functionName`, in camelCase with no separators.",
      dynamicName:
        "Write the Effect.fn name as a string literal so the span is searchable; put runtime values in span attributes.",
    },
  },
  createOnce(context) {
    const checkUnnamed = (call: ESTree.CallExpression) => {
      const expected = expectedName(context, call)
      const [preferred] = expected
      const report = {
        node: call,
        messageId: "missingName",
        data: { expected: preferred ?? "name" },
      }
      context.report(
        preferred === undefined || expected.length > 1
          ? report
          : {
              ...report,
              fix: (fixer) =>
                fixer.insertTextAfter(
                  call.callee,
                  `(${JSON.stringify(preferred)})`
                ),
            }
      )
    }
    const checkNamed = (call: ESTree.CallExpression, name: ESTree.Node) => {
      const actual = staticString(name)
      if (actual === undefined) {
        if (!isDynamicSpanShape(name)) {
          context.report({ node: name, messageId: "dynamicName" })
        }
        return
      }
      const { parent } = call
      const value =
        parent.type === "CallExpression" && parent.callee === call
          ? parent
          : call
      const expected = expectedName(context, value)
      const [preferred] = expected
      if (preferred !== undefined && !expected.includes(actual)) {
        const report = {
          node: name,
          messageId: "mismatch",
          data: { actual, expected: preferred },
        }
        context.report(
          expected.length > 1
            ? report
            : {
                ...report,
                fix: (fixer) =>
                  fixer.replaceText(name, JSON.stringify(preferred)),
              }
        )
      } else if (!NAME_FORMAT.test(actual)) {
        context.report({ node: name, messageId: "format" })
      }
    }
    return {
      CallExpression(node) {
        if (!isEffectMember(context, node.callee, "Effect", FN)) {
          return
        }
        const [first] = node.arguments
        if (first === undefined || isFunctionNode(first)) {
          checkUnnamed(node)
        } else {
          checkNamed(node, first)
        }
      },
    }
  },
})
