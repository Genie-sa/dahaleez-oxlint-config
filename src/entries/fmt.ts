import type { OxfmtConfig } from "oxfmt"

export interface FmtOptions {
  /**
   * Sort Tailwind classes. Pass the stylesheet that imports Tailwind (v4) and
   * the class-merging helpers whose arguments hold classes.
   */
  readonly tailwind?: {
    readonly stylesheet: string
    readonly functions?: ReadonlyArray<string>
  }
  /** Paths oxfmt leaves alone, on top of what `.gitignore` already skips. */
  readonly ignorePatterns?: ReadonlyArray<string>
}

const DEFAULT_TAILWIND_FUNCTIONS: ReadonlyArray<string> = ["cn", "cva", "clsx"]

const baseConfig = (): OxfmtConfig => ({
  useTabs: false,
  tabWidth: 2,
  printWidth: 80,
  endOfLine: "lf",
  singleQuote: false,
  jsxSingleQuote: false,
  quoteProps: "as-needed",
  semi: false,
  trailingComma: "es5",
  arrowParens: "always",
  bracketSpacing: true,
  bracketSameLine: false,
  insertFinalNewline: true,
  sortPackageJson: false,
  sortImports: true,
  overrides: [
    { files: ["**/*.json", "**/*.jsonc"], options: { trailingComma: "none" } },
  ],
})

const withTailwind = (
  config: OxfmtConfig,
  tailwind: FmtOptions["tailwind"]
): OxfmtConfig =>
  tailwind === undefined
    ? config
    : {
        ...config,
        sortTailwindcss: {
          stylesheet: tailwind.stylesheet,
          functions: [...(tailwind.functions ?? DEFAULT_TAILWIND_FUNCTIONS)],
        },
      }

const withIgnorePatterns = (
  config: OxfmtConfig,
  ignorePatterns: FmtOptions["ignorePatterns"]
): OxfmtConfig =>
  ignorePatterns === undefined
    ? config
    : { ...config, ignorePatterns: [...ignorePatterns] }

/**
 * The dahaleez oxfmt config: 80 columns, two-space indent, double quotes, no
 * semicolons, trailing commas where ES5 allows them, sorted imports. oxfmt
 * has no `extends`, so the config file exports the result:
 *
 * ```ts
 * // oxfmt.config.ts
 * import { fmt } from "dahaleez-oxlint-config/fmt"
 *
 * export default fmt()
 * ```
 */
export const fmt = (options: FmtOptions = {}): OxfmtConfig =>
  withIgnorePatterns(
    withTailwind(baseConfig(), options.tailwind),
    options.ignorePatterns
  )
