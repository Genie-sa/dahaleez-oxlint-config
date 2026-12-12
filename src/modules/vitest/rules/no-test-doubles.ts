import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { memberName } from "../../../lib/ast.ts"
import { effectRef } from "../../../lib/effect-imports.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"
import { importsVitest, isInsideGlobalTest } from "../internal/test-files.ts"
import { mutatesApi, replacesApi } from "../internal/test-mutations.ts"
import { localValue, viMethod } from "../internal/vitest-api.ts"

const TEST_PATH =
  /(?:^|\/)(?:__tests__|tests?|testing|test-utils)\/|(?:^|[./])(?:test|spec|integration|e2e|fixture|mock|setup)\.[cm]?[jt]sx?$/u
const REPLACEMENTS = new Set([
  "mockImplementation",
  "mockImplementationOnce",
  "withImplementation",
  "mockReturnThis",
  "mockReturnValue",
  "mockReturnValueOnce",
  "mockResolvedValue",
  "mockResolvedValueOnce",
  "mockRejectedValue",
  "mockRejectedValueOnce",
])
const STUBS = new Set(["stubGlobal", "mockObject", "importMock"])

const implemented = (
  context: Context,
  node: ESTree.CallExpression
): boolean => {
  const [first] = node.arguments
  return (
    first !== undefined &&
    !isGlobalNamed(context, localValue(context, first), "undefined")
  )
}

export const noTestDoubles: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Flag implemented Vitest mocks, stubbed globals, prototype replacements and `Layer.mock`. Allow observation with `vi.fn()` and `vi.spyOn()`.",
    },
    schema: [],
    messages: {
      double:
        "Use the real implementation or an in-memory adapter. Keep spies and empty `vi.fn()` calls for observing interactions.",
      mutation:
        "Inject the dependency into the code under test. Replacing a global API or prototype can change other tests.",
    },
  },
  createOnce(context) {
    let testing = false
    const inTest = (node: ESTree.Node): boolean =>
      testing || isInsideGlobalTest(context, node)
    return {
      before() {
        testing = TEST_PATH.test(context.filename.replaceAll("\\", "/"))
        return (
          testing ||
          /vitest|mock|\b(?:it|test|describe|suite|vi)\b/u.test(
            context.sourceCode.text
          )
        )
      },
      Program(node) {
        testing ||= importsVitest(node)
      },
      CallExpression(node) {
        const callee = localValue(context, node.callee)
        const method = viMethod(context, callee)
        if (method !== undefined) {
          if (
            STUBS.has(method) ||
            (method === "fn" && implemented(context, node))
          ) {
            context.report({ node, messageId: "double" })
          }
          return
        }
        const ref = effectRef(context, callee)
        if (ref?.module === "Layer" && ref.member === "mock") {
          context.report({ node, messageId: "double" })
          return
        }
        if (callee.type !== "MemberExpression") {
          return
        }
        const name = memberName(callee)
        if (name !== undefined && REPLACEMENTS.has(name) && inTest(node)) {
          context.report({ node, messageId: "double" })
        } else if (mutatesApi(context, node) && inTest(node)) {
          context.report({ node, messageId: "mutation" })
        }
      },
      AssignmentExpression(node) {
        if (replacesApi(context, node.left) && inTest(node)) {
          context.report({ node, messageId: "mutation" })
        }
      },
      UnaryExpression(node) {
        if (
          node.operator === "delete" &&
          replacesApi(context, node.argument) &&
          inTest(node)
        ) {
          context.report({ node, messageId: "mutation" })
        }
      },
    }
  },
})
