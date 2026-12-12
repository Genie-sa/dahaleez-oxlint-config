import { spawnSync } from "node:child_process"
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import { expect, it } from "vitest"

const ROOT = resolve(import.meta.dirname, "../..")
const CLI = join(ROOT, "node_modules", ".bin", "effect-tsgo")
const NODE = "dahaleez-oxlint-config/tsconfig/node"
const EFFECT = "dahaleez-oxlint-config/tsconfig/effect"

it.each(["tsc", "tsrs"])(
  "opts into Effect compiler errors with %s while keeping the Node preset",
  (compiler) => {
    const dir = mkdtempSync(join(tmpdir(), "dahaleez-effect-"))
    const modules = join(dir, "node_modules")
    const config = join(dir, "tsconfig.json")
    const check = (presets: ReadonlyArray<string>, parameter: string) => {
      writeFileSync(config, JSON.stringify({ extends: presets }))
      writeFileSync(
        join(dir, "app.mts"),
        `import { Effect } from "effect"

export const fail = (cause: ${parameter}) => Effect.fail(cause)
export const pid = process.pid
`
      )
      return spawnSync(
        CLI,
        [compiler, "--noEmit", "--pretty", "false", "-p", config],
        {
          cwd: ROOT,
          encoding: "utf8",
        }
      )
    }
    try {
      mkdirSync(modules)
      symlinkSync(ROOT, join(modules, "dahaleez-oxlint-config"), "junction")
      for (const name of ["effect", "@types"]) {
        symlinkSync(
          join(ROOT, "node_modules", name),
          join(modules, name),
          "junction"
        )
      }
      const baseline = check([NODE], "unknown")
      expect(baseline).toMatchObject({ status: 0 })
      const invalid = check([NODE, EFFECT], "unknown")
      expect(invalid.status).toBeGreaterThan(0)
      expect(invalid.stdout + invalid.stderr).toContain(
        "effect(anyUnknownInErrorContext)"
      )
      const valid = check([NODE, EFFECT], "string")
      expect(valid).toMatchObject({ status: 0 })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
)
