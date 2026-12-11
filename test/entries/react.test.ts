import { describe, expect, it } from "vitest"

import { findingsOf, lintProject } from "../oxlint.ts"

const CONFIG = `import { react } from "dahaleez-oxlint-config/react"
import { defineConfig } from "oxlint"

export default defineConfig({ extends: [react()], env: react().env })
`

/**
 * `badge.tsx`, `save-transition.tsx` and `location.js` report nothing: a plain
 * component, an async handler run through `startTransition`, and a JavaScript
 * file reading `window` under `react().env`.
 */
const FILES = {
  "src/greeting.tsx": `import { useEffect, useMemo, useState } from "react"

export const Greeting = ({ name }: { readonly name: string }) => {
  const [upper, setUpper] = useState("")
  useEffect(() => {
    setUpper(name.toUpperCase())
  }, [name])
  const label = useMemo(() => upper.trim(), [upper])
  return <ul>{[label].map((item) => <li>{item}</li>)}</ul>
}
`,
  "src/badge.tsx": `interface BadgeProps {
  readonly label: string
}

export const Badge = ({ label }: BadgeProps) => <span>{label}</span>
`,
  "src/title.tsx": `import { useEffect } from "react"

export const Title = ({ text }: { readonly text: string }) => {
  // why: the document title lives outside React.
  useEffect(() => {
    document.title = text
  })
  return <h1>{text}</h1>
}
`,
  "src/save-button.tsx": `declare const save: () => Promise<void>

export const SaveButton = () => (
  <button type="button" onClick={async () => { await save() }}>
    Save
  </button>
)
`,
  "src/save-transition.tsx": `import { startTransition } from "react"

declare const save: () => Promise<void>

export const SaveTransition = () => (
  <button
    type="button"
    onClick={() => {
      startTransition(async () => {
        await save()
      })
    }}
  >
    Save
  </button>
)
`,
  "src/layout.tsx": `import { useLayoutEffect, useState } from "react"

export const Layout = () => {
  const [mounted, setMounted] = useState(false)
  // why: show the content once the browser has laid it out.
  useLayoutEffect(() => {
    setMounted(true)
  }, [])
  return mounted ? <span /> : null
}
`,
  "src/location.js": `export const href = window.location.href
`,
}

describe("react()", () => {
  it("reports exactly the findings its native, @dahaleez/react and @dahaleez/use-effect rules produce", async () => {
    const diagnostics = await lintProject({
      config: CONFIG,
      dependencies: { react: "^19.0.0" },
      files: FILES,
    })
    expect(findingsOf(diagnostics)).toStrictEqual([
      "src/greeting.tsx @dahaleez/react(no-manual-memo)",
      "src/greeting.tsx @dahaleez/react(require-effect-reason)",
      "src/greeting.tsx @dahaleez/use-effect(no-derived-state)",
      "src/greeting.tsx react(jsx-key)",
      "src/greeting.tsx react(set-state-in-effect)",
      "src/layout.tsx react(set-state-in-effect)",
      "src/save-button.tsx typescript(no-misused-promises)",
      "src/title.tsx @dahaleez/react(require-effect-dependencies)",
    ])
  }, 60_000)
})
