import type { ESTree } from "@oxlint/plugins"

import { importsFrom } from "../../../lib/imports.ts"

const TEST_SOURCES: ReadonlySet<string> = new Set(["vitest", "@effect/vitest"])

/** The file imports from `vitest` or `@effect/vitest`, which is what makes it a test file to the testing rules. */
export const importsTestRunner = (program: ESTree.Program): boolean =>
  importsFrom(program, (source) => TEST_SOURCES.has(source))
