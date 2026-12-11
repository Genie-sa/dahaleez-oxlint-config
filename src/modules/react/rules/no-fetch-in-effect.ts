import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  propertyNamed,
  staticMemberName,
  staticString,
  unwrapChain,
} from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { importOf } from "../../../lib/imports.ts"
import { constValue, isGlobalNamed } from "../../../lib/scope.ts"
import { enclosingEffect } from "../internal/react-imports.ts"

const FETCHING_HOOKS: ReadonlySet<string> = new Set([
  "useEffect",
  "useLayoutEffect",
])

const HTTP_CLIENTS: ReadonlySet<string> = new Set(["axios", "ky", "superagent"])

/** Client methods that read; a write in an effect is an event handler's job, not a query's. */
const READ_METHODS: ReadonlySet<string> = new Set(["get", "head"])

/** Client methods that make an instance: `axios.create(…)`, `ky.extend(…)`. */
const INSTANCE_FACTORIES: ReadonlySet<string> = new Set(["create", "extend"])

const GLOBAL_OBJECTS: ReadonlyArray<string> = ["window", "globalThis", "self"]

const EFFECT_RUNS: ReadonlySet<string> = new Set([
  "runPromise",
  "runPromiseExit",
  "runFork",
  "runCallback",
])

/** Matched against whole URL segments, so `/api/login` and `/catalog` still count as data. */
const ANALYTICS_SEGMENTS: ReadonlySet<string> = new Set([
  "analytics",
  "telemetry",
  "track",
  "log",
  "ping",
  "beacon",
  "metrics",
  "event",
])

const isFetch = (context: Context, callee: ESTree.Node): boolean => {
  if (isGlobalNamed(context, callee, "fetch")) {
    return true
  }
  return (
    callee.type === "MemberExpression" &&
    staticMemberName(callee) === "fetch" &&
    GLOBAL_OBJECTS.some((name) => isGlobalNamed(context, callee.object, name))
  )
}

/** The default or namespace import of an HTTP client, or a same-file `const` instance made from one. */
const isHttpClient = (context: Context, node: ESTree.Node): boolean => {
  if (node.type !== "Identifier") {
    return false
  }
  const binding = importOf(context, node)
  if (binding !== undefined) {
    return (
      !binding.typeOnly &&
      HTTP_CLIENTS.has(binding.source) &&
      (binding.imported === "default" || binding.imported === undefined)
    )
  }
  const value = constValue(context, node)
  if (value === node || value.type !== "CallExpression") {
    return false
  }
  const callee = unwrapChain(value.callee)
  const factory = staticMemberName(callee)
  return (
    callee.type === "MemberExpression" &&
    factory !== undefined &&
    INSTANCE_FACTORIES.has(factory) &&
    isHttpClient(context, callee.object)
  )
}

/** The `method` an options object spells, upper-cased; `undefined` when absent or dynamic. */
const methodOf = (options: ESTree.Node | undefined): string | undefined => {
  const property = propertyNamed(options, "method")
  return property === undefined
    ? undefined
    : staticString(property.value)?.toUpperCase()
}

const isRead = (options: ESTree.Node | undefined): boolean => {
  const method = methodOf(options)
  return method === undefined || method === "GET"
}

const isAnalyticsUrl = (url: ESTree.Node | undefined): boolean => {
  if (url === undefined) {
    return false
  }
  const text =
    url.type === "TemplateLiteral"
      ? url.quasis.map((quasi) => quasi.value.cooked ?? "").join("")
      : (staticString(url) ?? "")
  return text
    .toLowerCase()
    .split(/[/.?]/u)
    .some((segment) => ANALYTICS_SEGMENTS.has(segment))
}

const isDataRequest = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const callee = unwrapChain(call.callee)
  const [first, second] = call.arguments
  if (isAnalyticsUrl(first)) {
    return false
  }
  if (isFetch(context, callee)) {
    return isRead(second)
  }
  if (isHttpClient(context, callee)) {
    return isRead(first?.type === "ObjectExpression" ? first : second)
  }
  const method = staticMemberName(callee)
  return (
    callee.type === "MemberExpression" &&
    method !== undefined &&
    READ_METHODS.has(method) &&
    isHttpClient(context, callee.object)
  )
}

export const noFetchInEffect: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow loading data inside `useEffect` or `useLayoutEffect` with `fetch`, axios, ky, superagent or an `Effect.run*` call. An effect fetch starts after render, races when inputs change, and has no cache; load it with TanStack Query or a route loader.",
    },
    schema: [],
    messages: {
      fetchInEffect:
        "Load this data with TanStack Query (`useQuery`) or a route loader instead of fetching in `{{hook}}`: an effect fetch starts after render, races when its inputs change, and has no cache or deduplication.",
      effectRunInEffect:
        "Run this Effect from a TanStack Query `queryFn` or a route loader instead of `Effect.{{run}}` in `{{hook}}`: an effect fetch starts after render, races when its inputs change, and has no cache or deduplication.",
    },
  },
  createOnce(context) {
    return {
      before: () => context.sourceCode.text.includes("Effect"),
      CallExpression(node) {
        const ref = effectRef(context, node.callee)
        const run =
          ref?.module === "Effect" && EFFECT_RUNS.has(ref.member)
            ? ref.member
            : undefined
        if (run === undefined && !isDataRequest(context, node)) {
          return
        }
        const effect = enclosingEffect(context, node, FETCHING_HOOKS)
        if (effect === undefined) {
          return
        }
        context.report(
          run === undefined
            ? { node, messageId: "fetchInEffect", data: { hook: effect.hook } }
            : {
                node,
                messageId: "effectRunInEffect",
                data: { hook: effect.hook, run },
              }
        )
      },
    }
  },
})
