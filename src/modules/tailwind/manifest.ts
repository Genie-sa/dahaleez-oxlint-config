import { defineManifest } from "../../lib/compose.ts"
import type { ModuleManifest } from "../../lib/types.ts"

export const tailwindManifest: ModuleManifest<
  "prefer-cn" | "require-static-classes" | "use-logical-classes"
> = defineManifest({
  name: "@dahaleez/tailwind",
  plugin: new URL("./plugin.js", import.meta.url).href,
  packages: ["tailwindcss"],
  option: "tailwind",
  enabledWhen: "auto-enabled when `tailwindcss` is a dependency",
  rules: {
    "prefer-cn": {},
    "require-static-classes": {},
    "use-logical-classes": {},
  },
})
