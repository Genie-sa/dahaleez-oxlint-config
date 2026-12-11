import type { RuleMap } from "../../lib/types.ts"

/** The React Compiler's diagnostics, from eslint-plugin-react-hooks, run natively by oxlint. */
const REACT_COMPILER_RULES: RuleMap = {
  "react/capitalized-calls": "error",
  "react/error-boundaries": "error",
  "react/exhaustive-effect-dependencies": "error",
  "react/globals": "error",
  "react/hooks": "error",
  "react/immutability": "error",
  "react/incompatible-library": "error",
  "react/invariant": "error",
  "react/purity": "error",
  "react/refs": "error",
  "react/rule-suppression": "error",
  "react/set-state-in-render": "error",
  "react/static-components": "error",
  "react/syntax": "error",
  "react/todo": "error",
  "react/unsupported-syntax": "error",
}

/**
 * `@dahaleez/use-effect` reports the same positions and names the refactor,
 * so the native rule that only names the symptom stays off.
 * `react/set-state-in-effect` stays on: it also covers `useLayoutEffect`,
 * which the vendored rules skip.
 */
const COVERED_BY_USE_EFFECT_RULES: RuleMap = {
  "react/no-deriving-state-in-effects": "off",
  "react/set-state-in-effect": "error",
}

/**
 * Every native rule that checks how `useMemo`, `useCallback` or `memo` is
 * written. `@dahaleez/react/no-manual-memo` bans the call itself, so these
 * would only report it a second time.
 */
const COVERED_BY_NO_MANUAL_MEMO: RuleMap = {
  "react/memo-dependencies": "off",
  "react/preserve-manual-memoization": "off",
  "react/use-memo": "off",
  "react/void-use-memo": "off",
}

/** The nine rules of eslint-plugin-react-you-might-not-need-an-effect, vendored as `@dahaleez/use-effect`. */
export const USE_EFFECT_RULES: RuleMap = {
  "@dahaleez/use-effect/no-adjust-state-on-prop-change": "error",
  "@dahaleez/use-effect/no-chain-state-updates": "error",
  "@dahaleez/use-effect/no-derived-state": "error",
  "@dahaleez/use-effect/no-event-handler": "error",
  "@dahaleez/use-effect/no-external-store-subscription": "error",
  "@dahaleez/use-effect/no-initialize-state": "error",
  "@dahaleez/use-effect/no-pass-data-to-parent": "error",
  "@dahaleez/use-effect/no-pass-live-state-to-parent": "error",
  "@dahaleez/use-effect/no-reset-all-state-on-prop-change": "error",
}

/**
 * Every rule whose whole complaint is that a value is allocated during
 * render. The React Compiler memoizes exactly those, and their suggested fix
 * is a `useMemo` that `@dahaleez/react/no-manual-memo` bans.
 */
export const renderIdentityRules = (reactCompiler: boolean): RuleMap => {
  const severity = reactCompiler ? "off" : "error"
  return {
    "react-perf/jsx-no-jsx-as-prop": severity,
    "react-perf/jsx-no-new-array-as-prop": severity,
    "react-perf/jsx-no-new-function-as-prop": severity,
    "react-perf/jsx-no-new-object-as-prop": severity,
    "react/jsx-no-constructed-context-values": severity,
    "react/no-object-type-as-default-prop": severity,
  }
}

const REACT_RULES: RuleMap = {
  "react/button-has-type": "error",
  "react/checked-requires-onchange-or-readonly": "error",
  "react/display-name": "error",
  "react/exhaustive-deps": "error",
  "react/forward-ref-uses-ref": "error",
  "react/hook-use-state": "error",
  "react/iframe-missing-sandbox": "error",
  "react/jsx-boolean-value": ["error", "never"],
  "react/jsx-curly-brace-presence": [
    "error",
    { props: "never", children: "never", propElementValues: "always" },
  ],
  "react/jsx-filename-extension": [
    "error",
    { extensions: [".tsx"], allow: "as-needed" },
  ],
  "react/jsx-fragments": ["error", "syntax"],
  "react/jsx-key": "error",
  "react/jsx-no-comment-textnodes": "error",
  "react/jsx-no-duplicate-props": "error",
  "react/jsx-no-script-url": "error",
  "react/jsx-no-target-blank": "error",
  "react/jsx-no-undef": "error",
  "react/jsx-no-useless-fragment": "error",
  "react/jsx-pascal-case": "error",
  "react/jsx-props-no-spread-multi": "error",
  "react/no-array-index-key": "error",
  "react/no-children-prop": "error",
  "react/no-clone-element": "error",
  "react/no-danger": "error",
  "react/no-danger-with-children": "error",
  "react/no-did-mount-set-state": "error",
  "react/no-did-update-set-state": "error",
  "react/no-direct-mutation-state": "error",
  "react/no-find-dom-node": "error",
  "react/no-is-mounted": "error",
  "react/no-namespace": "error",
  "react/no-react-children": "error",
  "react/no-render-return-value": "error",
  "react/no-string-refs": "error",
  "react/no-this-in-sfc": "error",
  "react/no-unescaped-entities": "error",
  "react/no-unknown-property": "error",
  "react/no-unsafe": "error",
  "react/no-unstable-nested-components": "error",
  "react/no-will-update-set-state": "error",
  "react/only-export-components": "off",
  "react/prefer-function-component": "error",
  "react/react-in-jsx-scope": "off",
  "react/require-render-return": "error",
  "react/rules-of-hooks": "error",
  "react/self-closing-comp": "error",
  "react/style-prop-object": "error",
  "react/void-dom-elements-no-children": "error",
}

const JSX_A11Y_RULES: RuleMap = {
  "jsx-a11y/alt-text": "error",
  "jsx-a11y/anchor-ambiguous-text": "error",
  "jsx-a11y/anchor-has-content": "error",
  "jsx-a11y/anchor-is-valid": "error",
  "jsx-a11y/aria-activedescendant-has-tabindex": "error",
  "jsx-a11y/aria-props": "error",
  "jsx-a11y/aria-proptypes": "error",
  "jsx-a11y/aria-role": "error",
  "jsx-a11y/aria-unsupported-elements": "error",
  "jsx-a11y/autocomplete-valid": "error",
  "jsx-a11y/click-events-have-key-events": "error",
  "jsx-a11y/control-has-associated-label": "off",
  "jsx-a11y/heading-has-content": "error",
  "jsx-a11y/html-has-lang": "error",
  "jsx-a11y/iframe-has-title": "error",
  "jsx-a11y/img-redundant-alt": "error",
  "jsx-a11y/interactive-supports-focus": "error",
  "jsx-a11y/label-has-associated-control": "error",
  "jsx-a11y/lang": "error",
  "jsx-a11y/media-has-caption": "error",
  "jsx-a11y/mouse-events-have-key-events": "error",
  "jsx-a11y/no-access-key": "error",
  "jsx-a11y/no-aria-hidden-on-focusable": "error",
  "jsx-a11y/no-autofocus": ["error", { ignoreNonDOM: true }],
  "jsx-a11y/no-distracting-elements": "error",
  "jsx-a11y/no-interactive-element-to-noninteractive-role": "error",
  "jsx-a11y/no-noninteractive-element-interactions": "error",
  "jsx-a11y/no-noninteractive-element-to-interactive-role": "error",
  "jsx-a11y/no-noninteractive-tabindex": "error",
  "jsx-a11y/no-redundant-roles": "error",
  "jsx-a11y/no-static-element-interactions": "error",
  "jsx-a11y/prefer-tag-over-role": "error",
  "jsx-a11y/role-has-required-aria-props": "error",
  "jsx-a11y/role-supports-aria-props": "error",
  "jsx-a11y/scope": "error",
  "jsx-a11y/tabindex-no-positive": "error",
}

export const REACT_BASE_RULES: RuleMap = {
  ...REACT_RULES,
  ...REACT_COMPILER_RULES,
  ...COVERED_BY_USE_EFFECT_RULES,
  ...COVERED_BY_NO_MANUAL_MEMO,
  ...JSX_A11Y_RULES,
}

/**
 * A no-op handler (`onClose={() => {}}`) is ordinary in JSX, and React 19's
 * `ReactNode` includes `Promise`, so these base rules stay off in `.tsx`.
 */
export const OFF_IN_COMPONENT_FILES: ReadonlyArray<string> = [
  "eslint/no-empty-function",
]

/** File-based routers name files after URL segments: `$id.tsx`, `_layout.tsx`, `[slug].tsx`. */
export const ROUTE_FILES: ReadonlyArray<string> = [
  "**/routes/**",
  "**/app/**/page.tsx",
  "**/app/**/layout.tsx",
  "**/pages/**",
]

export const OFF_IN_ROUTE_FILES: ReadonlyArray<string> = [
  "unicorn/filename-case",
  "import/no-default-export",
]
