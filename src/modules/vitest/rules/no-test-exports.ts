import { defineRule } from "@oxlint/plugins"
import type { ESTree, Rule } from "@oxlint/plugins"

import { importsVitest } from "../internal/test-files.ts"

const TEST_FILE = /\.(?:test|spec|integration|e2e)\.[cm]?[jt]sx?$/u

const exportsSomething = (statement: ESTree.Node): boolean => {
  switch (statement.type) {
    case "ExportNamedDeclaration":
      return statement.declaration !== null || statement.specifiers.length > 0
    case "ExportDefaultDeclaration":
    case "ExportAllDeclaration":
    case "TSExportAssignment":
      return true
    default:
      return false
  }
}

export const noTestExports: Rule = defineRule({
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow exports from a test file (`*.test.*`, `*.spec.*`, `*.integration.*` or `*.e2e.*` importing `vitest` or `@effect/vitest`): a test that another file imports runs its suite there too.",
    },
    schema: [],
    messages: {
      testExport:
        "Move this into a module the tests import, and keep the test file export-free: a test file is an entry point, and importing one registers its suite again in the importer.",
    },
  },
  createOnce(context) {
    return {
      before() {
        return TEST_FILE.test(context.filename)
      },
      Program(program) {
        if (!importsVitest(program)) {
          return
        }
        for (const statement of program.body) {
          if (exportsSomething(statement)) {
            context.report({ node: statement, messageId: "testExport" })
          }
        }
      },
    }
  },
})
