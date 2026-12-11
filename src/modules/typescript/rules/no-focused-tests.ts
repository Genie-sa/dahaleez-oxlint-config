import { defineRule } from "@oxlint/plugins"
import type { Context, ESTree, Rule } from "@oxlint/plugins"

import { memberName, unwrapChain } from "../../../lib/ast.ts"
import { importOf } from "../../../lib/imports.ts"
import type { ImportOf } from "../../../lib/imports.ts"
import { constInitializer, isUnshadowedGlobal } from "../../../lib/scope.ts"

/**
 * Roots a test runner hangs `.only` off: Vitest, Jest, Mocha, node:test,
 * Playwright, AVA, tape, TestCafe and Gherkin runners. The set covers
 * eslint-plugin-no-only-tests' default block list.
 */
const TEST_ROOTS: ReadonlySet<string> = new Set([
  "describe",
  "it",
  "test",
  "context",
  "suite",
  "bench",
  "tape",
  "fixture",
  "serial",
  "Feature",
  "Scenario",
  "Given",
  "When",
  "Then",
  "And",
])

/** Globals Vitest defines, which native `vitest/no-focused-tests` checks. */
const VITEST_GLOBALS: ReadonlySet<string> = new Set([
  "describe",
  "it",
  "test",
  "bench",
  "suite",
])

const VITEST_MODULES: ReadonlySet<string> = new Set([
  "vitest",
  "@effect/vitest",
])

/** Names a project re-exports from its own fixtures module (Playwright's `test.extend`), trusted from any source. */
const PORTABLE_ROOTS: ReadonlySet<string> = new Set(["describe", "it", "test"])

const RUNNER_MODULES: ReadonlySet<string> = new Set([
  "vitest",
  "@effect/vitest",
  "@playwright/test",
  "node:test",
  "@jest/globals",
  "bun:test",
  "ava",
  "mocha",
  "tap",
])

/** Jest's focused aliases, which exist only as globals. */
const FOCUSED_GLOBALS: ReadonlySet<string> = new Set([
  "fit",
  "fdescribe",
  "ftest",
])

/** How many `const` hops a derived test API is followed: `const check = test.extend({})`. */
const MAX_ALIAS_DEPTH = 3

const MAY_FOCUS = /\bonly\b|\bf(?:it|describe|test)\b/

interface TestApi {
  readonly name: string
  /** The chain starts at Vitest: an import from it, or one of its globals. */
  readonly vitest: boolean
}

/**
 * The receiver chain under `.only`, outermost first, through member reads,
 * calls and tagged templates: `test.skipIf(c).only` reads as
 * `[test, test.skipIf, test.skipIf(c)]`.
 */
const receiverChain = (node: ESTree.Node): ReadonlyArray<ESTree.Node> => {
  const unwrapped = unwrapChain(node)
  if (unwrapped.type === "MemberExpression") {
    return [...receiverChain(unwrapped.object), unwrapped]
  }
  if (unwrapped.type === "CallExpression") {
    return [...receiverChain(unwrapped.callee), unwrapped]
  }
  if (unwrapped.type === "TaggedTemplateExpression") {
    return [...receiverChain(unwrapped.tag), unwrapped]
  }
  return [unwrapped]
}

const importedApiName = (
  binding: ImportOf,
  root: { readonly name: string },
  next: ESTree.Node | undefined
): string | undefined => {
  if (binding.imported === "default") {
    return root.name
  }
  if (binding.imported !== undefined) {
    return binding.imported
  }
  return next?.type === "MemberExpression" ? memberName(next) : undefined
}

/**
 * The test API a chain starts from: an unshadowed global, an import from a
 * test runner (under any alias, or the member after a namespace import), a
 * `test`, `it` or `describe` from any module, or a `const` derived from one.
 */
const testApi = (
  context: Context,
  chain: ReadonlyArray<ESTree.Node>,
  depth: number
): TestApi | undefined => {
  const [root, next] = chain
  if (root?.type !== "Identifier") {
    return undefined
  }
  if (isUnshadowedGlobal(context, root)) {
    return TEST_ROOTS.has(root.name)
      ? { name: root.name, vitest: VITEST_GLOBALS.has(root.name) }
      : undefined
  }
  const binding = importOf(context, root)
  if (binding !== undefined) {
    const name = importedApiName(binding, root, next)
    const trusted = RUNNER_MODULES.has(binding.source)
      ? TEST_ROOTS
      : PORTABLE_ROOTS
    return name !== undefined && trusted.has(name)
      ? { name, vitest: VITEST_MODULES.has(binding.source) }
      : undefined
  }
  const initializer = constInitializer(context, root)
  return initializer === undefined || depth >= MAX_ALIAS_DEPTH
    ? undefined
    : testApi(context, receiverChain(initializer), depth + 1)
}

/** The `.only` member a chain reads, if any: `test.only`, `test.only.each`, `test["only"]`. */
const focusedMember = (
  chain: ReadonlyArray<ESTree.Node>
): ESTree.MemberExpression | undefined =>
  chain.find(
    (link): link is ESTree.MemberExpression =>
      link.type === "MemberExpression" && memberName(link) === "only"
  )

const skipVitestOption = (options: ReadonlyArray<unknown>): boolean => {
  const [first] = options
  return (
    typeof first === "object" &&
    first !== null &&
    "skipVitest" in first &&
    first.skipVitest === true
  )
}

/**
 * `node` is called, directly or further along its chain: `x.only(…)`,
 * `x.only.each([])(…)`, or as a template tag, `x.only.each\`…\`(…)`.
 */
const isCalled = (node: ESTree.Node): boolean => {
  const { parent } = node
  if (parent?.type === "MemberExpression" && parent.object === node) {
    return isCalled(parent)
  }
  if (parent?.type === "CallExpression" && parent.callee === node) {
    return true
  }
  if (parent?.type === "TaggedTemplateExpression" && parent.tag === node) {
    return true
  }
  return parent?.type === "ChainExpression" ? isCalled(parent) : false
}

export const noFocusedTests: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow focused tests (`.only`, `fit`, `fdescribe`) in any test runner, which silently skip the rest of the suite.",
    },
    schema: [
      {
        type: "object",
        properties: {
          skipVitest: {
            type: "boolean",
            default: false,
            description:
              "Skip chains that start at Vitest, for projects where native `vitest/no-focused-tests` checks them.",
          },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      focused:
        "Remove the focus (`.only`, `fit`, `fdescribe`) before committing: a focused test skips every other test in its file or run, so CI passes on a fraction of the suite.",
    },
  },
  createOnce(context) {
    let skipVitest = false

    const reportable = (api: TestApi | undefined): boolean =>
      api !== undefined && !(skipVitest && api.vitest)

    const isFocusedAlias = (callee: ESTree.IdentifierReference): boolean => {
      const initializer = constInitializer(context, callee)
      if (initializer === undefined) {
        return false
      }
      const chain = receiverChain(initializer)
      const only = focusedMember(chain)
      // why: the native Vitest rule misses `const focus = test.only`, so skipVitest still reports it.
      return (
        only !== undefined &&
        testApi(context, receiverChain(only.object), 0) !== undefined
      )
    }

    return {
      before() {
        skipVitest = skipVitestOption(context.options)
        return MAY_FOCUS.test(context.sourceCode.text)
      },
      MemberExpression(node) {
        if (
          memberName(node) === "only" &&
          isCalled(node) &&
          reportable(testApi(context, receiverChain(node.object), 0))
        ) {
          context.report({ node: node.property, messageId: "focused" })
        }
      },
      CallExpression(node) {
        const callee = unwrapChain(node.callee)
        if (callee.type !== "Identifier") {
          return
        }
        const isFocusedGlobal =
          !skipVitest &&
          FOCUSED_GLOBALS.has(callee.name) &&
          isUnshadowedGlobal(context, callee)
        if (isFocusedGlobal || isFocusedAlias(callee)) {
          context.report({ node: callee, messageId: "focused" })
        }
      },
    }
  },
})
