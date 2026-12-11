import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import {
  isFunctionNode,
  keyName,
  memberName,
  propertyNamed,
  returnedExpression,
  unwrapChain,
} from "../../../lib/ast.ts"
import { isPlainObject } from "../../../lib/decode.ts"
import { importedMember } from "../../../lib/imports.ts"
import { localValue, viMethod, vitestName } from "../internal/vitest-api.ts"

const DEFAULT_MAX_TIMEOUT_MS = 10_000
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

const numberValue = (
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

const timeoutLimit = (option: unknown): number =>
  isPlainObject(option) &&
  "maxTimeoutMs" in option &&
  typeof option.maxTimeoutMs === "number"
    ? option.maxTimeoutMs
    : DEFAULT_MAX_TIMEOUT_MS

export const noFlakeMasking: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow positive Vitest retry counts and test or hook timeouts above the configured limit (10,000 ms by default).",
    },
    schema: [
      {
        type: "object",
        properties: {
          maxTimeoutMs: {
            type: "integer",
            minimum: 1,
            default: DEFAULT_MAX_TIMEOUT_MS,
            description:
              "Largest allowed test or hook timeout in milliseconds.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      retry:
        "Remove the retry and synchronize the test with the operation that must finish. A passing retry hides the original failure.",
      timeout:
        "Keep the timeout at or below {{max}} ms and wait for an explicit completion signal or advance fake time.",
    },
  },
  createOnce(context) {
    let max = DEFAULT_MAX_TIMEOUT_MS
    const reported = new Set<ESTree.Node>()
    const configs = new Set<ESTree.Node>()

    const checkNumber = (
      node: ESTree.Node,
      kind: "retry" | "timeout"
    ): void => {
      const count = numberValue(context, node)
      const retry = kind === "retry"
      if (
        count === undefined ||
        !(count > (retry ? 0 : max)) ||
        reported.has(node)
      ) {
        return
      }
      reported.add(node)
      context.report(
        retry
          ? { node, messageId: "retry" }
          : {
              node,
              messageId: "timeout",
              data: { max: String(max) },
            }
      )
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
          checkNumber(count?.value ?? property.value, "retry")
        } else if (
          kind === "config"
            ? name === "testTimeout" || name === "hookTimeout"
            : name === "timeout"
        ) {
          checkNumber(property.value, "timeout")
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

    return {
      before() {
        reported.clear()
        configs.clear()
        max = timeoutLimit(context.options[0])
        return /vitest|\b(?:it|test|describe|suite|vi|(?:before|after|around)(?:Each|All))\b/u.test(
          context.sourceCode.text
        )
      },
      ExportDefaultDeclaration(node) {
        if (CONFIG_FILE.test(context.filename)) {
          checkConfig(node.declaration)
        }
      },
      CallExpression(node) {
        const [first, second, third] = node.arguments
        if (first === undefined) {
          return
        }
        const callee = localValue(context, node.callee)
        const config = importedMember(context, callee, CONFIG_SOURCES)
        if (config === "defineConfig" || config === "defineProject") {
          checkConfig(first)
        } else if (viMethod(context, callee) === "setConfig") {
          checkOptions(first, "config")
        } else if (
          second !== undefined &&
          HOOKS.has(vitestName(context, callee) ?? "")
        ) {
          checkNumber(second, "timeout")
        } else if (second !== undefined && registersTest(context, callee)) {
          checkOptions(second, "test")
          if (third !== undefined) {
            checkNumber(third, "timeout")
            checkOptions(third, "test")
          }
        }
      },
    }
  },
})
