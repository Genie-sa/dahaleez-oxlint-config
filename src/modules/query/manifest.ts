import { defineManifest } from "../../lib/compose.ts"
import type { ModuleManifest } from "../../lib/types.ts"

export const queryManifest: ModuleManifest<
  | "exhaustive-key"
  | "forward-signal"
  | "next-page-param-undefined"
  | "no-deprecated-filters"
  | "no-fetch-in-query-fn"
  | "no-inline-keys"
  | "no-overridden-callbacks"
  | "no-rest-destructuring"
  | "optimistic-update-complete"
  | "require-destructured-hooks"
  | "stable-query-client"
> = defineManifest({
  name: "@dahaleez/query",
  plugin: new URL("./plugin.js", import.meta.url).href,
  packages: ["@tanstack/react-query"],
  option: "query",
  enabledWhen: "auto-enabled when `@tanstack/react-query` is a dependency",
  rules: {
    "exhaustive-key": {},
    "forward-signal": {},
    "next-page-param-undefined": {},
    "no-deprecated-filters": {},
    "no-fetch-in-query-fn": {},
    "no-inline-keys": {},
    "no-overridden-callbacks": {},
    "no-rest-destructuring": {},
    "optimistic-update-complete": {},
    "require-destructured-hooks": {},
    "stable-query-client": {},
  },
})
