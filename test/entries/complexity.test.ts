import { expect, it } from "vitest"

import { effect } from "../../src/entries/effect.ts"
import { react } from "../../src/entries/react.ts"
import { typescript } from "../../src/entries/typescript.ts"
import { findingsOf, lintProject } from "../oxlint.ts"

const cognitive = "@dahaleez/typescript/max-cognitive-complexity"
const cyclomatic = "eslint/complexity"

it.each([typescript, react, effect])(
  "configures each complexity check independently in %s",
  (preset) => {
    expect(preset().rules).toMatchObject({
      [cognitive]: "error",
      [cyclomatic]: ["error", 20],
    })
    expect(
      preset({ complexity: { cognitive: 12, cyclomatic: false } }).rules
    ).toMatchObject({
      [cognitive]: ["error", 12],
      [cyclomatic]: "off",
    })
    expect(
      preset({ complexity: { cognitive: false, cyclomatic: 9 } }).rules
    ).toMatchObject({
      [cognitive]: "off",
      [cyclomatic]: ["error", 9],
    })
  }
)

const config = (
  options = ""
): string => `import { typescript } from "dahaleez-oxlint-config/typescript"
import { defineConfig } from "oxlint"

const preset = typescript(${options})

export default defineConfig({ extends: [preset], env: preset.env })
`

const signature = "export const canPublish = (draft: Draft): boolean =>"
const draft = `interface Draft {
  readonly ready: boolean
  readonly reviewed: boolean
  readonly approved: boolean
}
`

it("scores the same three decisions as nested checks and guard clauses", async () => {
  const diagnostics = await lintProject({
    config: config("{ complexity: { cognitive: 1, cyclomatic: 2 } }"),
    files: {
      "src/nested.ts": `${draft}
${signature} {
  if (draft.ready) {
    if (draft.reviewed) {
      if (draft.approved) {
        return true
      }
    }
  }

  return false
}
`,
      "src/combined.ts": `${draft}
${signature}
  draft.ready && draft.reviewed && draft.approved
`,
      "src/guards.ts": `${draft}
${signature} {
  if (!draft.ready) {
    return false
  }

  if (!draft.reviewed) {
    return false
  }

  if (!draft.approved) {
    return false
  }

  return true
}
`,
    },
  })
  expect(findingsOf(diagnostics)).toStrictEqual([
    "src/combined.ts eslint(complexity)",
    "src/guards.ts @dahaleez/typescript(max-cognitive-complexity)",
    "src/guards.ts eslint(complexity)",
    "src/nested.ts @dahaleez/typescript(max-cognitive-complexity)",
    "src/nested.ts eslint(complexity)",
  ])
  const messages = (filename: string) =>
    diagnostics
      .filter((item) => item.filename === filename)
      .map((item) => item.message)
  expect(messages("src/nested.ts")).toContainEqual(
    expect.stringContaining("Cognitive complexity 6 exceeds 1")
  )
  expect(messages("src/guards.ts")).toContainEqual(
    expect.stringContaining("Cognitive complexity 3 exceeds 1")
  )
  for (const file of ["src/nested.ts", "src/guards.ts"]) {
    expect(messages(file)).toContainEqual(
      expect.stringContaining("complexity of 4. Maximum allowed is 2")
    )
  }
  expect(messages("src/combined.ts")).toContainEqual(
    expect.stringContaining("complexity of 3. Maximum allowed is 2")
  )
})

it("scores Effect generators and match handlers as separate functions", async () => {
  const diagnostics = await lintProject({
    config: `import { effect } from "dahaleez-oxlint-config/effect"
import { defineConfig } from "oxlint"

const preset = effect({ complexity: { cognitive: 2, cyclomatic: 2 } })

export default defineConfig({ extends: [preset], env: preset.env })
`,
    files: {
      "src/program.ts": `import { Effect } from "effect"

declare const load: Effect.Effect<number, string>

export const program = Effect.gen(function* () {
  const value = yield* load

  if (value > 0) {
    if (value < 10) {
      return value
    }
  }

  return 0
})

export const result = Effect.match(program, {
  onFailure: () => 0,
  onSuccess: (value) => {
    if (value > 0) {
      if (value < 5) {
        return value
      }
    }

    return 0
  },
})
`,
    },
  })
  expect(diagnostics).toHaveLength(4)
  for (const line of [5, 19]) {
    const messages = diagnostics
      .filter((item) => item.line === line)
      .map((item) => item.message)
    expect(messages).toContainEqual(
      expect.stringContaining("Cognitive complexity 3 exceeds 2")
    )
    expect(messages).toContainEqual(
      expect.stringContaining("complexity of 3. Maximum allowed is 2")
    )
  }
})

const dispatch = (count: number): string => `export const label = (value) => {
  switch (value) {
${Array.from({ length: count }, (_, index) => `    case ${index}:\n      return "item-${index}"`).join("\n")}
    default:
      return "unknown"
  }
}
`

it("enforces the default cyclomatic limit in JavaScript at 21 paths", async () => {
  const diagnostics = await lintProject({
    config: config(),
    files: {
      "src/at-limit.js": dispatch(19),
      "src/over-limit.js": dispatch(20),
    },
  })
  expect(findingsOf(diagnostics)).toStrictEqual([
    "src/over-limit.js eslint(complexity)",
  ])
})
