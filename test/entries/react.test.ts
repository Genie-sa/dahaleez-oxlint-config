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
  "src/resize.ts": `import { useEffect } from "react"

export const useResize = (onResize: () => void): void => {
  // why: Synchronize with the browser viewport.
  useEffect(() => {
    window.addEventListener("resize", onResize)

    return () => window.removeEventListener("scroll", onResize)
  }, [onResize])
}
`,
  "src/frame.ts": `import { useEffect } from "react"

export const useFrame = (render: FrameRequestCallback): void => {
  // why: Synchronize with the browser paint cycle.
  useEffect(() => {
    requestAnimationFrame(render)
  }, [render])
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
      "src/frame.ts @dahaleez/react(no-uncancelled-animation-frame)",
      "src/greeting.tsx @dahaleez/react(no-manual-memo)",
      "src/greeting.tsx @dahaleez/react(require-effect-reason)",
      "src/greeting.tsx @dahaleez/use-effect(no-derived-state)",
      "src/greeting.tsx react(jsx-key)",
      "src/greeting.tsx react(set-state-in-effect)",
      "src/layout.tsx react(set-state-in-effect)",
      "src/resize.ts @dahaleez/react(valid-effect-cleanup)",
      "src/save-button.tsx typescript(no-misused-promises)",
      "src/title.tsx @dahaleez/react(require-effect-dependencies)",
    ])
  })

  it("enables Query and Tailwind checks only when their dependencies are present", async () => {
    const files = {
      "src/query.d.ts": `declare module "@tanstack/react-query" {
  export class QueryClient { clear(): void }

  export function useQuery(options: {
    queryKey: ReadonlyArray<string>
    queryFn: () => Promise<string>
  }): { data: string, isLoading: boolean }
}
`,
      "src/cache.ts": `import { QueryClient } from "@tanstack/react-query"

export const useCache = (): QueryClient => new QueryClient()
`,
      "src/status.ts": `import { useQuery } from "@tanstack/react-query"

const key = ["user"] as const

export const useStatus = (load: () => Promise<string>): boolean => {
  const { data, ...rest } = useQuery({ queryKey: key, queryFn: load })

  return rest.isLoading && data.length === 0
}
`,
      "src/tag.tsx": `declare const cn: (input: string) => string

export const Tag = ({ tone }: { readonly tone: string }) => <div className={cn(\`bg-\${tone}-500\`)} />
`,
    }
    const dependencies = { react: "^19.0.0" }
    const enabled = await lintProject({
      config: CONFIG,
      files,
      dependencies: {
        ...dependencies,
        "@tanstack/react-query": "^5.0.0",
        tailwindcss: "^4.0.0",
      },
    })
    expect(findingsOf(enabled)).toStrictEqual([
      "src/cache.ts @dahaleez/query(stable-query-client)",
      "src/status.ts @dahaleez/query(no-rest-destructuring)",
      "src/tag.tsx @dahaleez/tailwind(require-static-classes)",
    ])
    const disabled = await lintProject({ config: CONFIG, files, dependencies })
    expect(findingsOf(disabled)).toStrictEqual([])
  })
})
