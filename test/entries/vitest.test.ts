import { describe, expect, it } from "vitest"

import { findingsOf, lintProject } from "../oxlint.ts"

const CONFIG = `import { typescript } from "dahaleez-oxlint-config/typescript"
import { defineConfig } from "oxlint"

const preset = typescript()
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

describe("Vitest detection and module mocking", () => {
  it("checks retries and ineffective polling when Vitest is a dependency", async () => {
    const diagnostics = await lintProject({
      config: `${CONFIG}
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
      config: `${CONFIG}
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
