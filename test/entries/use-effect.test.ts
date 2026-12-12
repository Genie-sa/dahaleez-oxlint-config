import { expect, it } from "vitest"

import { findingsOf, lintProject } from "../oxlint.ts"

const CONFIG = `import { react } from "dahaleez-oxlint-config/react"
import { defineConfig } from "oxlint"

const preset = react()
export default defineConfig({
  extends: [preset],
  env: preset.env,
  overrides: [{ files: ["src/allowed.tsx"], rules: { "@dahaleez/use-effect/no-event-handler": "off" } }],
})
`

const event = `import { useEffect } from "react"

declare const notify: () => void

export const Notice = ({ visible }: { readonly visible: boolean }) => {
  useEffect(() => {
    if (visible) {
      notify()
    }
  }, [visible])

  return <span />
}
`

const files = {
  "src/allowed.tsx": event,
  "src/event.tsx": event,
  "src/adjust.ts": `import { useEffect, useState } from "react"

export const useSelection = (id: string): number => {
  const [index, setIndex] = useState(1)
  useEffect(() => setIndex(0), [id])

  return index
}
`,
  "src/chain.ts": `import { useEffect, useState } from "react"

interface Progress {
  readonly ready: boolean
  readonly setStep: (step: number) => void
}

export const useReady = (): Progress => {
  const [step, setStep] = useState(0)
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [step])

  return { ready, setStep }
}
`,
  "src/derived.ts": `import { useEffect as sync, useState as state } from "react"

export const useLabel = (id: string): string => {
  const [label, setLabel] = state("")
  sync(() => setLabel(id.toUpperCase()), [id])

  return label
}
`,
  "src/init.ts": `import { useEffect, useState } from "react"

export const useMounted = (): boolean => {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  return mounted
}
`,
  "src/reset.tsx": `import { useEffect, useState } from "react"

export const Form = ({ id }: { readonly id: string }) => {
  const [text, setText] = useState("")
  useEffect(() => setText(""), [id])

  return <span>{text}</span>
}
`,
  "src/store.ts": `import { useEffect, useState } from "react"

declare const store: { subscribe: (fn: (v: string) => void) => () => void }

export const useStatus = (): string => {
  const [status, setStatus] = useState("")
  useEffect(() => store.subscribe(setStatus), [])

  return status
}
`,
  "src/data.ts": `import { useEffect } from "react"

declare const useData: () => string

export const useReport = (notify: (value: string) => void): void => {
  const data = useData()
  useEffect(() => notify(data), [notify, data])
}
`,
  "src/live.ts": `import { useEffect, useState } from "react"

export const useReport = (notify: (value: string) => void): (value: string) => void => {
  const [value, setValue] = useState("")
  useEffect(() => notify(value), [notify, value])

  return setValue
}
`,
}

it("loads all nine effect rules under their existing IDs and respects overrides", async () => {
  const diagnostics = await lintProject({
    config: CONFIG,
    files,
    dependencies: { react: "^19.0.0" },
  })
  expect(findingsOf(diagnostics)).toStrictEqual([
    "src/adjust.ts @dahaleez/use-effect(no-adjust-state-on-prop-change)",
    "src/adjust.ts react(exhaustive-effect-dependencies)",
    "src/adjust.ts react(set-state-in-effect)",
    "src/chain.ts @dahaleez/use-effect(no-chain-state-updates)",
    "src/chain.ts react(exhaustive-effect-dependencies)",
    "src/chain.ts react(set-state-in-effect)",
    "src/data.ts @dahaleez/use-effect(no-pass-data-to-parent)",
    "src/derived.ts @dahaleez/use-effect(no-derived-state)",
    "src/event.tsx @dahaleez/use-effect(no-event-handler)",
    "src/init.ts @dahaleez/use-effect(no-initialize-state)",
    "src/init.ts react(set-state-in-effect)",
    "src/live.ts @dahaleez/use-effect(no-pass-live-state-to-parent)",
    "src/reset.tsx @dahaleez/use-effect(no-adjust-state-on-prop-change)",
    "src/reset.tsx @dahaleez/use-effect(no-reset-all-state-on-prop-change)",
    "src/reset.tsx react(exhaustive-effect-dependencies)",
    "src/reset.tsx react(set-state-in-effect)",
    "src/store.ts @dahaleez/use-effect(no-external-store-subscription)",
  ])
})
