import { fileURLToPath } from "node:url"

import { isEnabled, majorOf } from "./detect.ts"
import type {
  ModuleManifest,
  OxlintConfig,
  OxlintOverride,
  RuleFlags,
  RuleMap,
} from "./types.ts"

/** Each module option an entry exposes, by the name its manifest's `option` gives. */
export type ModuleToggles = Readonly<Record<string, boolean | undefined>>

export interface Composed {
  readonly plugins: NonNullable<OxlintConfig["plugins"]>
  readonly jsPlugins: Array<string>
  readonly rules: RuleMap
  readonly overrides: Array<OxlintOverride>
}

export const defineManifest = <const RuleName extends string>(
  manifest: ModuleManifest<RuleName>
): ModuleManifest<RuleName> => manifest

const ruleId = (manifest: ModuleManifest, rule: string): string =>
  `${manifest.name}/${rule}`

const isModuleOn = (
  manifest: ModuleManifest,
  toggles: ModuleToggles
): boolean =>
  isEnabled(
    manifest.option === undefined ? undefined : toggles[manifest.option],
    manifest.packages
  )

const meetsMinMajor = (flags: RuleFlags): boolean =>
  Object.entries(flags.minMajor ?? {}).every(([name, major]) => {
    const found = majorOf(name)
    return found !== undefined && found >= major
  })

const isRuleOn = (flags: RuleFlags): boolean =>
  flags.defaultOff !== true &&
  isEnabled(undefined, flags.packages) &&
  meetsMinMajor(flags)

/** The override that turns `rules` off in `files`; none when either is empty. */
export const offIn = (
  files: ReadonlyArray<string>,
  rules: ReadonlyArray<string>
): Array<OxlintOverride> =>
  files.length === 0 || rules.length === 0
    ? []
    : [
        {
          files: [...files],
          rules: Object.fromEntries(rules.map((rule) => [rule, "off"])),
        },
      ]

/**
 * The config one set of modules contributes: each enabled module's plugin
 * file, its custom rules at their shipped setting, its built-in rules, and an
 * `overrides` entry for every rule scoped by files.
 *
 * A shipped override only ever turns a rule off. oxlint applies an extended
 * config's overrides after the consumer's own top-level `rules`, so an
 * override that turned a rule on, or changed its options, would beat a
 * consumer who switched that rule off.
 */
export const composeModules = (
  manifests: ReadonlyArray<ModuleManifest>,
  toggles: ModuleToggles
): Composed => {
  const plugins = new Set<NonNullable<OxlintConfig["plugins"]>[number]>()
  const jsPlugins: Array<string> = []
  const rules: RuleMap = {}
  const overrides: Array<OxlintOverride> = []

  for (const manifest of manifests) {
    if (!isModuleOn(manifest, toggles)) {
      continue
    }
    const ids: Array<string> = []
    for (const [name, flags] of Object.entries(manifest.rules)) {
      if (!isRuleOn(flags)) {
        continue
      }
      const id = ruleId(manifest, name)
      ids.push(id)
      rules[id] = flags.setting ?? "error"
      overrides.push(...offIn(flags.offIn ?? [], [id]))
    }
    if (ids.length > 0) {
      jsPlugins.push(fileURLToPath(manifest.plugin))
    }
    for (const plugin of manifest.builtinPlugins ?? []) {
      plugins.add(plugin)
    }
    Object.assign(rules, manifest.builtinRules)
    overrides.push(
      ...offIn(manifest.offIn ?? [], [
        ...ids,
        ...Object.keys(manifest.builtinRules ?? {}),
      ])
    )
  }

  return { plugins: [...plugins], jsPlugins, rules, overrides }
}
