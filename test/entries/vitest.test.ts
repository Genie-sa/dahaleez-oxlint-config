import { describe, expect, it } from "vitest"

import { findingsOf, lintProject } from "../oxlint.ts"

const config = (
  options = ""
): string => `import { typescript } from "dahaleez-oxlint-config/typescript"
import { defineConfig } from "oxlint"

const preset = typescript(${options})
`

const FILES = {
  "src/mock.test.ts": `import { vi } from "vitest"

vi.mock("./api")
`,
  "src/retry.test.ts": `import { expect, it } from "vitest"

it("formats a price", { retry: 5 }, () => {
  expect(String(42)).toBe("42")
})
`,
  "src/poll.test.ts": `import { vi } from "vitest"

declare const state: { readonly ready: boolean }

await vi.waitFor(() => state.ready)
`,
  "src/ready.test.ts": `import { vi } from "vitest"

declare const state: { readonly ready: boolean }

await vi.waitUntil(() => state.ready)
`,
}

const TIMING_FILES = {
  "src/delay.test.ts": `import { expect, it } from "vitest"

declare const delay: (ms: number) => Promise<void>

it("reads data", async () => {
  await delay(50)
  expect(String(42)).toBe("42")
})
`,
  "src/short.test.ts": `import { expect, it } from "vitest"

it("reads data", { timeout: 3000 }, () => {
  expect(String(42)).toBe("42")
})
`,
  "src/long.test.ts": `import { expect, it } from "vitest"

it("reads data", { timeout: 20_000 }, () => {
  expect(String(42)).toBe("42")
})
`,
  "src/double.test.ts": `import { expect, it, vi } from "vitest"

it("reads data", () => {
  const read = vi.fn<() => number>(() => 42)
  expect(read()).toBe(42)
})
`,
  "src/spy.test.ts": `import { expect, it, vi } from "vitest"

it("sends data", async () => {
  const send = vi.fn<() => void>()
  await vi.waitFor(() => expect(send).toHaveBeenCalled())
})
`,
}

describe("Vitest detection and module mocking", () => {
  it("checks test reliability when only @effect/vitest is declared", async () => {
    const diagnostics = await lintProject({
      config: `${config()}
export default defineConfig({ extends: [preset], env: preset.env })
`,
      dependencies: { "@effect/vitest": "^4.0.0" },
      files: TIMING_FILES,
    })
    expect(findingsOf(diagnostics)).toStrictEqual([
      "src/delay.test.ts @dahaleez/vitest(no-fixed-wait-in-tests)",
      "src/double.test.ts @dahaleez/vitest(no-test-doubles)",
      "src/long.test.ts @dahaleez/vitest(no-flake-masking)",
      "src/short.test.ts @dahaleez/vitest(no-flake-masking-timeout)",
      "src/spy.test.ts @dahaleez/vitest(no-unsignaled-poll)",
    ])
    expect(new Set(diagnostics.map((item) => item.severity))).toStrictEqual(
      new Set(["error"])
    )
  })

  it("respects an explicit Vitest opt-out", async () => {
    const diagnostics = await lintProject({
      config: `${config("{ vitest: false }")}
export default defineConfig({ extends: [preset], env: preset.env })
`,
      dependencies: { vitest: "^5.0.0" },
      files: TIMING_FILES,
    })
    expect(findingsOf(diagnostics)).toStrictEqual([])
  })

  it("checks retries and ineffective polling when Vitest is a dependency", async () => {
    const diagnostics = await lintProject({
      config: `${config()}
export default defineConfig({ extends: [preset], env: preset.env })
`,
      dependencies: { vitest: "^5.0.0" },
      files: FILES,
    })
    expect(findingsOf(diagnostics)).toStrictEqual([
      "src/poll.test.ts @dahaleez/vitest(no-unsignaled-poll)",
      "src/retry.test.ts @dahaleez/vitest(no-flake-masking)",
    ])
  })

  it("can forbid module mocks independently of the Vitest rules", async () => {
    const diagnostics = await lintProject({
      config: `${config()}
export default defineConfig({
  extends: [preset],
  env: preset.env,
  rules: { "@dahaleez/typescript/no-module-mocking": "error" },
})
`,
      files: FILES,
    })
    expect(findingsOf(diagnostics)).toStrictEqual([
      "src/mock.test.ts @dahaleez/typescript(no-module-mocking)",
    ])
  })
})
