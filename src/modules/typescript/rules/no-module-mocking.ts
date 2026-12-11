import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { memberName, unwrapChain } from "../../../lib/ast.ts"
import { importedMember } from "../../../lib/imports.ts"
import { constValue, isUnshadowedGlobal } from "../../../lib/scope.ts"

const RUNNERS = new Set([
  "vitest",
  "@effect/vitest",
  "@jest/globals",
  "bun:test",
  "node:test",
])

const VITEST_METHODS = new Set(["mock", "doMock", "importMock"])
const JEST_METHODS = new Set([
  "mock",
  "doMock",
  "setMock",
  "unstable_mockModule",
])

/** Only Vitest and Jest expose their mocking API as a global. */
const runnerApi = (context: Context, node: ESTree.Node): string | undefined => {
  const api = unwrapChain(constValue(context, unwrapChain(node)))
  if (
    api.type === "Identifier" &&
    api.name !== "mock" &&
    isUnshadowedGlobal(context, api)
  ) {
    return api.name
  }
  return importedMember(context, api, RUNNERS)
}

const replacesModule = (api: string | undefined, method: string): boolean => {
  switch (api) {
    case "vi":
    case "vitest":
      return VITEST_METHODS.has(method)
    case "jest":
      return JEST_METHODS.has(method)
    case "mock":
      return method === "module"
    default:
      return false
  }
}

export const noModuleMocking: Rule = defineRule({
  meta: {
    type: "suggestion",
    docs: {
      description:
        "Disallow replacing entire modules through Vitest, Jest, Bun or Node test APIs. Individual spies and function doubles are allowed.",
    },
    schema: [],
    messages: {
      moduleMock:
        "Pass the dependency into the code under test and supply a test implementation instead of replacing the module with `{{api}}.{{method}}`.",
    },
  },
  createOnce(context) {
    return {
      before: () => /mock|module/iu.test(context.sourceCode.text),
      CallExpression(node) {
        const callee = unwrapChain(
          constValue(context, unwrapChain(node.callee))
        )
        if (callee.type !== "MemberExpression") {
          return
        }
        const method = memberName(callee)
        if (method === undefined) {
          return
        }
        const api = runnerApi(context, callee.object)
        if (api !== undefined && replacesModule(api, method)) {
          context.report({
            node: callee,
            messageId: "moduleMock",
            data: { api, method },
          })
        }
      },
    }
  },
})
