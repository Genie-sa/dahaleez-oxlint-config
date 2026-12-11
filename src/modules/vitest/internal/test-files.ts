import type { Context, ESTree } from "@oxlint/plugins"

import { ancestors, unwrapExpression } from "../../../lib/ast.ts"
import { importsFrom } from "../../../lib/imports.ts"
import { isGlobalNamed } from "../../../lib/scope.ts"

export const VITEST_SOURCES: ReadonlySet<string> = new Set([
  "vitest",
  "@effect/vitest",
])

/** The file imports its test API from `vitest` or `@effect/vitest`. */
export const importsVitest = (program: ESTree.Program): boolean =>
  importsFrom(program, (source) => VITEST_SOURCES.has(source))

const TEST_GLOBALS: ReadonlyArray<string> = ["describe", "it", "test", "suite"]

/** Inside a `describe`/`it`/`test` callback under vitest's globals mode, where nothing is imported. */
export const isInsideGlobalTest = (
  context: Context,
  node: ESTree.Node
): boolean => {
  for (const ancestor of ancestors(node)) {
    if (ancestor.type !== "CallExpression") {
      continue
    }
    let root: ESTree.Node = unwrapExpression(ancestor.callee)
    while (root.type === "MemberExpression" || root.type === "CallExpression") {
      root = unwrapExpression(
        root.type === "MemberExpression" ? root.object : root.callee
      )
    }
    if (TEST_GLOBALS.some((name) => isGlobalNamed(context, root, name))) {
      return true
    }
  }
  return false
}
