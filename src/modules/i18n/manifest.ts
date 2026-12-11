import { defineManifest } from "../../lib/compose.ts"
import type { ModuleManifest } from "../../lib/types.ts"

export const i18nManifest: ModuleManifest<
  "no-bare-attrs" | "no-bare-text" | "no-bare-toast"
> = defineManifest({
  name: "@dahaleez/i18n",
  plugin: new URL("./plugin.js", import.meta.url).href,
  packages: [
    "i18next",
    "react-i18next",
    "@lingui/core",
    "@lingui/react",
    "react-intl",
    "use-intl",
    "next-intl",
    "@inlang/paraglide-js",
  ],
  option: "i18n",
  enabledWhen:
    "auto-enabled when an i18n library (i18next, Lingui, react-intl, use-intl, next-intl, Paraglide) is a dependency",
  rules: {
    "no-bare-attrs": {},
    "no-bare-text": {},
    "no-bare-toast": {},
  },
})
