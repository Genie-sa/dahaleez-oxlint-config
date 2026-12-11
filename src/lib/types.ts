import type { Context, ESTree, Rule } from "@oxlint/plugins"
import type { OxlintConfig, OxlintOverride } from "oxlint"

export type { Context, ESTree, OxlintConfig, OxlintOverride, Rule }

/**
 * What an entry returns. `env` is always set, because oxlint reads `env` only
 * from the root config: the consumer copies it there (`env: react().env`).
 */
export type EntryConfig = OxlintConfig & {
  readonly env: NonNullable<OxlintConfig["env"]>
}

export type RuleMap = NonNullable<OxlintConfig["rules"]>

export type RuleSetting = RuleMap[string]

export type JsPluginEntry = NonNullable<OxlintConfig["jsPlugins"]>[number]

export type ModuleName = `@dahaleez/${string}`

export interface RuleFlags {
  /** Ships off: the rule needs a project decision (paths, names) before it can run. */
  readonly defaultOff?: true
  /** Turns on only when one of these packages is a dependency, on top of the module's own gate. */
  readonly packages?: ReadonlyArray<string>
  /** Turns on only when each named package is installed (or declared) at this major or later. */
  readonly minMajor?: Readonly<Record<string, number>>
  /** Severity and options the entry sets instead of a bare `"error"`. */
  readonly setting?: RuleSetting
  /** Files where the rule is off, because the code it targets belongs there. */
  readonly offIn?: ReadonlyArray<string>
}

export interface RestrictedPath {
  readonly name: string
  readonly importNames?: ReadonlyArray<string>
  readonly message: string
}

export interface RestrictedPattern {
  readonly group: ReadonlyArray<string>
  readonly message: string
}

export interface RestrictedImports {
  readonly paths?: ReadonlyArray<RestrictedPath>
  readonly patterns?: ReadonlyArray<RestrictedPattern>
}

/**
 * What an entry needs to know about a module without loading its rule code:
 * the plugin file oxlint loads, the gate that turns it on, and each rule's
 * flags. The plugin file's `rules` object is typed against `rules` here, so a
 * rule added to one and not the other fails to compile.
 */
export interface ModuleManifest<RuleName extends string = string> {
  readonly name: ModuleName
  /** `import.meta.url` of the module's plugin file. */
  readonly plugin: string
  /** Turns the module on when one of these is a dependency; absent means always on. */
  readonly packages?: ReadonlyArray<string>
  /** Entry option that forces the module on or off. */
  readonly option?: string
  /** One line for the generated docs: when the module is on. */
  readonly enabledWhen: string
  readonly rules: Readonly<Record<RuleName, RuleFlags>>
  /** Native oxlint plugins the module's built-in rules come from. */
  readonly builtinPlugins?: ReadonlyArray<
    NonNullable<OxlintConfig["plugins"]>[number]
  >
  /** Native oxlint rules the module turns on with it. */
  readonly builtinRules?: RuleMap
  /** Files where the module's rules, custom and built-in, are off. */
  readonly offIn?: ReadonlyArray<string>
}

export type RulesOf<Manifest extends ModuleManifest> = Readonly<
  Record<keyof Manifest["rules"], Rule>
>
