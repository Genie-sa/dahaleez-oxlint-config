import { execFileSync } from "node:child_process"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import { describe, expect, it } from "vitest"

import { effect } from "../../src/entries/effect.ts"
import { react } from "../../src/entries/react.ts"
import { typescript } from "../../src/entries/typescript.ts"
import type { OxlintConfig } from "../../src/lib/types.ts"

const ALL_ON = {
  vitest: true,
  query: true,
  tailwind: true,
  i18n: true,
} as const

const ENTRIES: ReadonlyArray<readonly [string, OxlintConfig]> = [
  ["typescript", typescript(ALL_ON)],
  ["react", react(ALL_ON)],
  [
    "effect",
    effect({
      ...ALL_ON,
      roots: ["src/main.ts"],
      promiseZones: ["src/routes/**"],
    }),
  ],
]

interface NativeRule {
  readonly scope: string
  readonly value: string
  readonly category: string
}

const ROOT = resolve(import.meta.dirname, "..", "..")

const nativeRules = (): ReadonlyArray<NativeRule> => {
  const output = execFileSync(
    join(ROOT, "node_modules", ".bin", "oxlint"),
    ["--rules", "--format", "json"],
    {
      cwd: tmpdir(),
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    }
  )
  const parsed: ReadonlyArray<NativeRule> = JSON.parse(output)
  return parsed
}

const pluginOfScope = (scope: string): string => scope.replaceAll("_", "-")

const DECIDED_CATEGORIES: ReadonlySet<string> = new Set([
  "correctness",
  "suspicious",
  "perf",
])

describe.each(ENTRIES)("%s()", (_name, config) => {
  it("ships overrides that only turn rules off", () => {
    for (const override of config.overrides ?? []) {
      for (const [rule, setting] of Object.entries(override.rules ?? {})) {
        expect({ rule, setting }).toStrictEqual({ rule, setting: "off" })
      }
    }
  })

  it("sets only native rules the installed oxlint knows", () => {
    const known = new Set(
      nativeRules().map((rule) => `${pluginOfScope(rule.scope)}/${rule.value}`)
    )
    const unknown = [
      ...Object.keys(config.rules ?? {}),
      ...(config.overrides ?? []).flatMap((override) =>
        Object.keys(override.rules ?? {})
      ),
    ].filter((id) => !id.startsWith("@") && !known.has(id))
    expect(unknown).toStrictEqual([])
  })

  it("decides every native correctness, suspicious and perf rule of its plugins", () => {
    const plugins = new Set<string>(config.plugins ?? [])
    const rules = config.rules ?? {}
    const undecided = nativeRules()
      .filter(
        (rule) =>
          DECIDED_CATEGORIES.has(rule.category) &&
          plugins.has(pluginOfScope(rule.scope))
      )
      .map((rule) => `${pluginOfScope(rule.scope)}/${rule.value}`)
      .filter((id) => !(id in rules))
    expect(undecided).toStrictEqual([])
  })
})

describe("entries compose in any order", () => {
  const base = typescript(ALL_ON).rules ?? {}

  it.each(ENTRIES.slice(1))(
    "%s() leaves every typescript() rule as typescript() sets it",
    (_name, config) => {
      const changed = Object.entries(config.rules ?? {})
        .filter(
          ([rule, setting]) =>
            rule in base &&
            JSON.stringify(base[rule]) !== JSON.stringify(setting)
        )
        .map(([rule]) => rule)
      expect(changed).toStrictEqual([])
    }
  )

  it("react() and effect() agree on every rule both set", () => {
    const reactRules = react(ALL_ON).rules ?? {}
    const effectRules = effect(ALL_ON).rules ?? {}
    const disagreements = Object.keys(reactRules).filter(
      (rule) =>
        rule in effectRules &&
        JSON.stringify(reactRules[rule]) !== JSON.stringify(effectRules[rule])
    )
    expect(disagreements).toStrictEqual([])
  })
})
