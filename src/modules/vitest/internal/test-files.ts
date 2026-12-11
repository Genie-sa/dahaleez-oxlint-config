import type { ESTree } from "@oxlint/plugins"

import { importsFrom } from "../../../lib/imports.ts"

export const VITEST_SOURCES: ReadonlySet<string> = new Set([
  "vitest",
  "@effect/vitest",
])

/** The file imports its test API from `vitest` or `@effect/vitest`. */
export const importsVitest = (program: ESTree.Program): boolean =>
  importsFrom(program, (source) => VITEST_SOURCES.has(source))
