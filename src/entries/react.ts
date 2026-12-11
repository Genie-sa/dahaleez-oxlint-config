import { fileURLToPath } from "node:url"

import { composeModules, offIn } from "../lib/compose.ts"
import type {
  JsPluginEntry,
  ModuleManifest,
  EntryConfig,
} from "../lib/types.ts"
import { i18nManifest } from "../modules/i18n/manifest.ts"
import { queryManifest } from "../modules/query/manifest.ts"
import { reactManifest } from "../modules/react/manifest.ts"
import { tailwindManifest } from "../modules/tailwind/manifest.ts"
import {
  OFF_IN_COMPONENT_FILES,
  OFF_IN_ROUTE_FILES,
  REACT_BASE_RULES,
  renderIdentityRules,
  ROUTE_FILES,
  USE_EFFECT_RULES,
} from "./rules/react.ts"
import { withBase } from "./typescript.ts"
import type { TypescriptOptions } from "./typescript.ts"

export interface ReactOptions extends TypescriptOptions {
  /**
   * Is the React Compiler on? Defaults to `true`, which every other React
   * setting here assumes. With `false` the render-identity rules
   * (`react-perf/*`, `react/jsx-no-constructed-context-values`) come back on.
   */
  readonly reactCompiler?: boolean
  /** `@dahaleez/query` rules. Detected from `@tanstack/react-query`. */
  readonly query?: boolean
  /** `@dahaleez/tailwind` rules. Detected from `tailwindcss`. */
  readonly tailwind?: boolean
  /** `@dahaleez/i18n` rules. Detected from i18next, Lingui, react-intl, use-intl, next-intl or Paraglide. */
  readonly i18n?: boolean
}

export const REACT_MODULES: ReadonlyArray<ModuleManifest> = [
  reactManifest,
  queryManifest,
  tailwindManifest,
  i18nManifest,
]

/**
 * eslint-plugin-react-you-might-not-need-an-effect, vendored at the package
 * root because the npm package pulls in all of ESLint as a peer. See
 * `vendor/react-use-effect/README.md`.
 */
export const USE_EFFECT_PLUGIN: JsPluginEntry = {
  name: "@dahaleez/use-effect",
  specifier: fileURLToPath(
    new URL("../../vendor/react-use-effect/index.mjs", import.meta.url)
  ),
}

/**
 * React on the web: everything in `typescript()`, plus react (with the React
 * Compiler diagnostics), jsx-a11y, `@dahaleez/react`, `@dahaleez/use-effect`, and the TanStack Query,
 * Tailwind and i18n modules when their libraries are dependencies.
 */
export const react = (options: ReactOptions = {}): EntryConfig => {
  const composed = composeModules(REACT_MODULES, {
    query: options.query,
    tailwind: options.tailwind,
    i18n: options.i18n,
  })
  const config = withBase(options, {
    plugins: ["react", "jsx-a11y", "react-perf", ...composed.plugins],
    jsPlugins: composed.jsPlugins,
    rules: {
      ...REACT_BASE_RULES,
      ...renderIdentityRules(options.reactCompiler ?? true),
      ...USE_EFFECT_RULES,
      ...composed.rules,
    },
    overrides: [
      ...offIn(["**/*.tsx"], OFF_IN_COMPONENT_FILES),
      ...offIn(ROUTE_FILES, OFF_IN_ROUTE_FILES),
      ...composed.overrides,
    ],
  })
  return {
    ...config,
    env: { ...config.env, browser: true },
    jsPlugins: [...(config.jsPlugins ?? []), USE_EFFECT_PLUGIN],
  }
}
