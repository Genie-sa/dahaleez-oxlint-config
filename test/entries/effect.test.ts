import { describe, expect, it } from "vitest"

import { findingsOf, lintProject } from "../oxlint.ts"

const CONFIG = `import { effect } from "dahaleez-oxlint-config/effect"
import { defineConfig } from "oxlint"

export default defineConfig({
  extends: [effect({ roots: ["src/app.ts"], promiseZones: ["src/routes/**"] })],
  env: effect().env,
})
`

/**
 * `program.ts` and the Promise zone `routes/user.ts` report nothing. The
 * configured root `app.ts` may run the program, so only the advice to use
 * `runMain` remains; `main.ts` matches a default root but not the configured
 * ones, so it reports the run as well.
 */
const FILES = {
  "src/zod.d.ts": `declare module "zod" {
  export const z: { readonly string: () => string }
}
`,
  "src/schema.ts": `import { z } from "zod"

export const name: string = z.string()
`,
  "src/user.ts": `import { Effect as Fx } from "effect"

export const loadUser = (id: string) => Fx.succeed(id).pipe(Fx.orDie)
`,
  "src/program.ts": `import { Effect } from "effect"

export const program: Effect.Effect<number> = Effect.succeed(1)
`,
  "src/app.ts": `import { Effect } from "effect"

import { program } from "./program.ts"

Effect.runFork(program)
`,
  "src/main.ts": `import { Effect } from "effect"

import { program } from "./program.ts"

Effect.runFork(program)
`,
  "src/run.ts": `import { Effect } from "effect"

import { program } from "./program.ts"

export const result = Effect.runPromise(program)
`,
  "src/routes/user.ts": `import { Effect } from "effect"

import { program } from "../program.ts"

export const handler = (): Promise<number> => Effect.runPromise(program)
`,
  "src/fetcher.ts": `import { Effect } from "effect"

export const one: Effect.Effect<number> = Effect.succeed(1)

export const load = async (): Promise<number> => {
  const value = await Promise.resolve(1)
  return value
}
`,
}

describe("effect()", () => {
  it("reports exactly the findings its rules, roots and Promise zones produce", async () => {
    const diagnostics = await lintProject({
      config: CONFIG,
      dependencies: { effect: "^4.1.7" },
      files: FILES,
    })
    expect(findingsOf(diagnostics)).toStrictEqual([
      "src/app.ts @dahaleez/effect(prefer-run-main)",
      "src/fetcher.ts @dahaleez/effect(no-promise-in-effect-code)",
      "src/main.ts @dahaleez/effect(no-run-outside-root)",
      "src/main.ts @dahaleez/effect(prefer-run-main)",
      "src/run.ts @dahaleez/effect(no-run-outside-root)",
      "src/schema.ts @dahaleez/effect(banned-imports)",
      "src/user.ts @dahaleez/effect(effect-import-style)",
      "src/user.ts @dahaleez/effect(no-effect-ordie)",
    ])
  }, 60_000)
})
