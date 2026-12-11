import { defineManifest } from "../../lib/compose.ts"
import type { ModuleManifest, RestrictedImports } from "../../lib/types.ts"

/** React APIs that React 19 removed or replaced, with the replacement each message names. */
export const REACT_19_BANS: RestrictedImports = {
  paths: [
    {
      name: "react",
      importNames: ["forwardRef"],
      message:
        "Take `ref` as a prop: React 19 passes it to function components, so `forwardRef` is no longer needed.",
    },
    {
      name: "react",
      importNames: ["useContext"],
      message:
        "Read the context with `use(Context)`, which also works after an early return.",
    },
    {
      name: "react",
      importNames: ["createFactory"],
      message: "React 19 removed it. Write JSX.",
    },
    {
      name: "react-dom",
      importNames: [
        "findDOMNode",
        "render",
        "hydrate",
        "unmountComponentAtNode",
        "unstable_renderSubtreeIntoContainer",
      ],
      message:
        'React 19 removed it. Render with `createRoot(container).render(…)` or `hydrateRoot` from "react-dom/client", and reach DOM nodes through a `ref`.',
    },
    {
      name: "react-dom",
      importNames: ["useFormState"],
      message: 'Use `useActionState` from "react".',
    },
    {
      name: "react-dom/test-utils",
      message:
        'Import `act` from "react"; React 19 removed the rest of `react-dom/test-utils`.',
    },
    {
      name: "react-test-renderer",
      message:
        "React 19 deprecated it. Render with @testing-library/react and query the DOM.",
    },
  ],
}

export const reactManifest: ModuleManifest<
  | "banned-imports"
  | "components-tsx-only"
  | "jsx-no-forbidden-nesting"
  | "no-context-provider"
  | "no-fetch-in-effect"
  | "no-manual-memo"
  | "no-svg-without-title"
  | "no-uncancelled-animation-frame"
  | "no-unlabeled-icon-button"
  | "no-use-no-memo"
  | "prefer-design-system"
  | "prefer-updater-function"
  | "require-effect-cleanup"
  | "require-effect-dependencies"
  | "require-effect-reason"
  | "require-ime-safe-enter-handler"
  | "valid-effect-cleanup"
> = defineManifest({
  name: "@dahaleez/react",
  plugin: new URL("./plugin.js", import.meta.url).href,
  enabledWhen: "always on via `react()`",
  rules: {
    "banned-imports": {
      minMajor: { react: 19 },
      setting: ["error", REACT_19_BANS],
    },
    "components-tsx-only": { defaultOff: true },
    "jsx-no-forbidden-nesting": {},
    "no-context-provider": { minMajor: { react: 19 } },
    "no-fetch-in-effect": {},
    "no-manual-memo": {},
    "no-svg-without-title": {},
    "no-uncancelled-animation-frame": {},
    "no-unlabeled-icon-button": {},
    "no-use-no-memo": {},
    "prefer-design-system": { defaultOff: true },
    "prefer-updater-function": {},
    "require-effect-cleanup": {},
    "require-effect-dependencies": {},
    "require-effect-reason": { defaultOff: true },
    "require-ime-safe-enter-handler": {},
    "valid-effect-cleanup": {},
  },
})
