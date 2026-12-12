import type { Context, ESTree, Visitor } from "@oxlint/plugins"

import {
  isFunctionNode,
  keyName,
  memberName,
  propertyNamed,
  returnedExpression,
  unwrapChain,
} from "../../../lib/ast.ts"
import { importedMember } from "../../../lib/imports.ts"
import { functionOf, isGlobalNamed } from "../../../lib/scope.ts"
import { localValue, viMethod, vitestName } from "./vitest-api.ts"

const EFFECT_VITEST = new Set(["@effect/vitest"])
const CONFIG_SOURCES: ReadonlySet<string> = new Set(["vitest/config", "vite"])
const CONFIG_FILE = /(?:^|[/\\])(?:vitest|vite)\.config\.[cm]?[jt]s$/u
const TESTS: ReadonlySet<string> = new Set(["it", "test", "describe", "suite"])
const HOOKS: ReadonlySet<string> = new Set([
  "beforeEach",
  "beforeAll",
  "afterEach",
  "afterAll",
  "aroundEach",
  "aroundAll",
])
const MODIFIERS: ReadonlySet<string> = new Set([
  "only",
  "skip",
  "todo",
  "fails",
  "concurrent",
  "sequential",
  "shuffle",
  "effect",
  "live",
  "scoped",
  "scopedLive",
])
const FACTORIES: ReadonlySet<string> = new Set([
  "each",
  "for",
  "runIf",
  "skipIf",
  "extend",
])

/** Only the resulting test takes options. The factory's own arguments are data. */
const registersTest = (
  context: Context,
  node: ESTree.Node,
  depth = 0
): boolean => {
  if (depth > 12) {
    return false
  }
  const callee = localValue(context, node)
  const factory =
    callee.type === "CallExpression" ||
    callee.type === "TaggedTemplateExpression"
  if (!factory && TESTS.has(vitestName(context, callee) ?? "")) {
    return true
  }
  let link = callee
  if (callee.type === "CallExpression") {
    link = unwrapChain(callee.callee)
  } else if (callee.type === "TaggedTemplateExpression") {
    link = unwrapChain(callee.tag)
  }
  return (
    link.type === "MemberExpression" &&
    (factory ? FACTORIES : MODIFIERS).has(memberName(link) ?? "") &&
    registersTest(context, link.object, depth + 1)
  )
}

export const numberValue = (
  context: Context,
  node: ESTree.Node,
  depth = 0
): number | undefined => {
  const value = localValue(context, node)
  if (value.type === "Literal" && typeof value.value === "number") {
    return value.value
  }
  if (value.type !== "BinaryExpression" || depth >= 5) {
    return undefined
  }
  const left = numberValue(context, value.left, depth + 1)
  const right = numberValue(context, value.right, depth + 1)
  if (left === undefined || right === undefined) {
    return undefined
  }
  switch (value.operator) {
    case "*":
      return left * right
    case "+":
      return left + right
    case "-":
      return left - right
    case "/":
      return left / right
    default:
      return undefined
  }
}

type Setting = "retry" | "timeout" | "flakyTest"

const isFlakyTest = (context: Context, callee: ESTree.Node): boolean =>
  importedMember(context, callee, EFFECT_VITEST) === "flakyTest" ||
  (callee.type === "MemberExpression" &&
    memberName(callee) === "flakyTest" &&
    importedMember(context, callee.object, EFFECT_VITEST) === "it")

/** A callback is also legal in the third argument when the second holds the test options. */
const acceptsTimeout = (
  context: Context,
  arg: ESTree.Node,
  callback: ESTree.Node
): boolean => {
  const value = localValue(context, arg)
  if (
    value.type === "SpreadElement" ||
    isGlobalNamed(context, value, "undefined") ||
    functionOf(context, value) !== undefined
  ) {
    return false
  }
  return (
    numberValue(context, value) !== undefined ||
    functionOf(context, callback) !== undefined
  )
}

export const testOptions = (
  context: Context,
  visit: (node: ESTree.Node, kind: Setting) => void
): Visitor => {
  if (
    !/vitest|\b(?:it|test|describe|suite|vi|(?:before|after|around)(?:Each|All))\b/u.test(
      context.sourceCode.text
    )
  ) {
    return {}
  }
  const reported = new Set<ESTree.Node>()
  const configs = new Set<ESTree.Node>()
  const check = (node: ESTree.Node, kind: Setting): void => {
    if (!reported.has(node)) {
      reported.add(node)
      visit(node, kind)
    }
  }
  const checkOptions = (
    options: ESTree.Node,
    kind: "config" | "test"
  ): void => {
    const value = localValue(context, options)
    if (value.type !== "ObjectExpression") {
      return
    }
    for (const property of value.properties) {
      if (property.type !== "Property") {
        continue
      }
      const name = keyName(property.key, property.computed)
      if (name === "retry") {
        const retry = localValue(context, property.value)
        const count = propertyNamed(retry, "count")
        check(count?.value ?? property.value, "retry")
      } else if (
        kind === "config"
          ? name === "testTimeout" || name === "hookTimeout"
          : name === "timeout"
      ) {
        check(property.value, "timeout")
      }
    }
  }

  const checkConfig = (node: ESTree.Node): void => {
    const value = localValue(context, node)
    if (configs.has(value)) {
      return
    }
    configs.add(value)
    if (isFunctionNode(value)) {
      const result = returnedExpression(value)
      if (result !== undefined) {
        checkConfig(result)
      }
      return
    }
    const test = propertyNamed(value, "test")
    if (test === undefined) {
      return
    }
    const options = localValue(context, test.value)
    checkOptions(options, "config")
    const projects = propertyNamed(options, "projects")
    const list = projects && localValue(context, projects.value)
    if (list?.type === "ArrayExpression") {
      for (const project of list.elements) {
        if (project !== null) {
          checkConfig(project)
        }
      }
    }
  }

  const checkTest = (
    callee: ESTree.Node,
    args: ReadonlyArray<ESTree.Argument>
  ): void => {
    const [, second, third, fourth] = args
    if (second === undefined) {
      return
    }
    if (HOOKS.has(vitestName(context, callee) ?? "")) {
      if (!isGlobalNamed(context, localValue(context, second), "undefined")) {
        check(second, "timeout")
      }
      return
    }
    const prop =
      callee.type === "MemberExpression" && memberName(callee) === "prop"
    if (!registersTest(context, prop ? callee.object : callee)) {
      return
    }
    if (!prop && localValue(context, second).type === "ObjectExpression") {
      checkOptions(second, "test")
      return
    }
    const trailing = prop ? fourth : third
    if (trailing !== undefined) {
      if (localValue(context, trailing).type === "ObjectExpression") {
        checkOptions(trailing, "test")
      } else if (
        acceptsTimeout(context, trailing, prop ? (third ?? second) : second)
      ) {
        check(trailing, "timeout")
      }
    }
  }

  return {
    ExportDefaultDeclaration(node) {
      if (CONFIG_FILE.test(context.filename)) {
        checkConfig(node.declaration)
      }
    },
    CallExpression(node) {
      const [first] = node.arguments
      const callee = localValue(context, node.callee)
      if (isFlakyTest(context, callee)) {
        check(node, "flakyTest")
        return
      }
      if (first === undefined) {
        return
      }
      const config = importedMember(context, callee, CONFIG_SOURCES)
      if (
        config === "defineConfig" ||
        config === "defineProject" ||
        config === "mergeConfig"
      ) {
        for (const arg of node.arguments) {
          checkConfig(arg)
        }
        return
      }
      if (viMethod(context, callee) === "setConfig") {
        checkOptions(first, "config")
        return
      }
      checkTest(callee, node.arguments)
    },
  }
}
