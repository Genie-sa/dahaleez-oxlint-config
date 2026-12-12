import type { Context, ESTree } from "@oxlint/plugins"

import {
  keyName,
  memberName,
  staticString,
  unwrapChain,
} from "../../../lib/ast.ts"
import { isGlobalNamed, isUnshadowedGlobal } from "../../../lib/scope.ts"
import { localValue } from "./vitest-api.ts"

const HOSTS = new Set(["globalThis", "global", "window", "self"])
const APIS = new Set([
  "fetch",
  "document",
  "navigator",
  "localStorage",
  "sessionStorage",
  "performance",
  "crypto",
  "Date",
  "AbortController",
  "AbortSignal",
  "Worker",
  "SharedWorker",
  "WebSocket",
  "XMLHttpRequest",
  "ResizeObserver",
  "IntersectionObserver",
  "MutationObserver",
  "BroadcastChannel",
  "FileReader",
  "CompressionStream",
  "DecompressionStream",
  "Notification",
  "CSS",
  "matchMedia",
  "visualViewport",
  "requestIdleCallback",
  "cancelIdleCallback",
  "requestAnimationFrame",
  "cancelAnimationFrame",
  "addEventListener",
  "removeEventListener",
  "dispatchEvent",
  "scrollTo",
  "scrollBy",
  "open",
  "screen",
  "innerWidth",
  "innerHeight",
  "devicePixelRatio",
])

const STORAGE = new Set([
  "getItem",
  "setItem",
  "removeItem",
  "clear",
  "key",
  "length",
])
const MEMBERS = new Map([
  ["Math", new Set(["random"])],
  ["Date", new Set(["now"])],
  ["performance", new Set(["now"])],
  ["crypto", new Set(["getRandomValues", "randomUUID"])],
  ["AbortSignal", new Set(["abort", "any", "timeout"])],
  [
    "document",
    new Set([
      "querySelector",
      "querySelectorAll",
      "getElementById",
      "createElement",
      "addEventListener",
      "removeEventListener",
      "dispatchEvent",
      "visibilityState",
      "hidden",
      "hasFocus",
    ]),
  ],
  ["history", new Set(["pushState", "replaceState", "go", "back", "forward"])],
  [
    "navigator",
    new Set([
      "clipboard",
      "permissions",
      "storage",
      "serviceWorker",
      "gpu",
      "credentials",
      "userAgent",
      "userAgentData",
      "webdriver",
      "platform",
      "onLine",
    ]),
  ],
  ["navigator.clipboard", new Set(["read", "readText", "write", "writeText"])],
  ["navigator.permissions", new Set(["query"])],
  [
    "navigator.credentials",
    new Set(["get", "create", "store", "preventSilentAccess"]),
  ],
  [
    "navigator.storage",
    new Set(["estimate", "persist", "persisted", "getDirectory"]),
  ],
  ["navigator.userAgentData", new Set(["getHighEntropyValues", "toJSON"])],
  ["localStorage", STORAGE],
  ["sessionStorage", STORAGE],
])

const globalPath = (
  context: Context,
  node: ESTree.Node
): string | undefined => {
  const value = unwrapChain(node)
  if (value.type === "Identifier" && isUnshadowedGlobal(context, value)) {
    return HOSTS.has(value.name) ? "" : value.name
  }
  if (value.type !== "MemberExpression") {
    return undefined
  }
  const key = memberName(value)
  const parent = globalPath(context, value.object)
  if (parent === undefined || key === undefined) {
    return undefined
  }
  return parent === "" ? key : `${parent}.${key}`
}

const replaces = (
  context: Context,
  target: ESTree.Node,
  key: string | undefined
): boolean => {
  if (key === undefined) {
    return false
  }
  const owner = localValue(context, target)
  if (owner.type === "MemberExpression" && memberName(owner) === "prototype") {
    return true
  }
  const path = globalPath(context, owner)
  return path === ""
    ? APIS.has(key)
    : path !== undefined && MEMBERS.get(path)?.has(key) === true
}

export const replacesApi = (context: Context, node: ESTree.Node): boolean => {
  const value = unwrapChain(node)
  if (value.type === "Identifier") {
    return APIS.has(value.name) && isUnshadowedGlobal(context, value)
  }
  return (
    value.type === "MemberExpression" &&
    replaces(context, value.object, memberName(value))
  )
}

export const mutatesApi = (
  context: Context,
  call: ESTree.CallExpression
): boolean => {
  const callee = localValue(context, call.callee)
  const [target, ...args] = call.arguments
  if (callee.type !== "MemberExpression" || target === undefined) {
    return false
  }
  const method = memberName(callee)
  const object = isGlobalNamed(context, callee.object, "Object")
  if (!object && !isGlobalNamed(context, callee.object, "Reflect")) {
    return false
  }
  if (object && (method === "assign" || method === "defineProperties")) {
    return args.some((arg) => {
      const value = localValue(context, arg)
      return (
        value.type === "ObjectExpression" &&
        value.properties.some(
          (field) =>
            field.type === "Property" &&
            replaces(context, target, keyName(field.key, field.computed))
        )
      )
    })
  }
  const [key] = args
  return (
    key !== undefined &&
    (method === "defineProperty" ||
      (!object && (method === "set" || method === "deleteProperty"))) &&
    replaces(context, target, staticString(localValue(context, key)))
  )
}
