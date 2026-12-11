import { ruleTester } from "../../../../test/rule-tester.ts"
import { requireEffectReason } from "./require-effect-reason.ts"

const imports =
  'import { useEffect, useLayoutEffect, useInsertionEffect } from "react"\n'
const missing = (hook: string) => [
  { messageId: "missingReason", data: { hook } },
]
const trivial = (hook: string, minWords = 3) => [
  { messageId: "trivialReason", data: { hook, minWords: String(minWords) } },
]

ruleTester("tsx").run("require-effect-reason", requireEffectReason, {
  valid: [
    {
      code: `${imports}export const useQuote = () => {
  // business-decision: Merchants require live prices while checkout is open.
  useEffect(() => subscribeToPrices(), [])
}
`,
    },
    {
      code: `${imports}export const useWidth = (onResize: () => void) => {
  // why: listens to the window's resize event
  useEffect(() => {
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [onResize])
}
`,
    },
    {
      code: `${imports}export const useMap = (map: { zoom(level: number): void }, level: number) => {
  // why: keeps the map widget's zoom
  // in sync with the level prop
  // oxlint-disable-next-line react/exhaustive-deps -- map is a stable widget handle
  useLayoutEffect(() => map.zoom(level), [level])
}
`,
    },
    {
      code: `${imports}export const useStyles = () => {
  // why: injects the theme stylesheet into document.head
  const done = useInsertionEffect(() => {})
  return done
}
`,
    },
    {
      code: 'import * as React from "react"\nexport const useTitle = (title: string) => {\n  // why: writes the document title for the browser tab\n  React.useEffect(() => { document.title = title }, [title])\n}\n',
    },
    {
      code: 'import { useEffect as effect } from "react"\nexport const useTitle = (title: string) => {\n  // why: writes the document title for the browser tab\n  effect(() => { document.title = title }, [title])\n}\n',
    },
    {
      code: "const useEffect = (run: () => void) => run()\nuseEffect(() => {})\n",
    },
    {
      code: 'import { useEffect } from "./scheduler"\nuseEffect(() => {})\n',
    },
    {
      code: `${imports}export const useTitle = (title: string) => {
  // why: syncs the document title
  useEffect(() => { document.title = title }, [title])
}
`,
      options: [{ minWords: 2 }],
    },
  ],
  invalid: [
    {
      code: `${imports}export const useTitle = (title: string) => {
  useEffect(() => { document.title = title }, [title])
}
`,
      errors: missing("useEffect"),
    },
    {
      code: `${imports}export const useTitle = (title: string) => {
  // why: writes the document title for the browser tab

  useEffect(() => { document.title = title }, [title])
}
`,
      errors: missing("useEffect"),
    },
    {
      code: `${imports}export const useTitle = (title: string) => {
  /* why: writes the document title for the browser tab */
  useLayoutEffect(() => { document.title = title }, [title])
}
`,
      errors: missing("useLayoutEffect"),
    },
    {
      code: `${imports}export const useTitle = (title: string) => {
  // Writes the document title for the browser tab.
  useEffect(() => { document.title = title }, [title])
}
`,
      errors: missing("useEffect"),
    },
    {
      code: `${imports}export const useTitle = (title: string) => {
  // why: sync
  useEffect(() => { document.title = title }, [title])
}
`,
      errors: trivial("useEffect"),
    },
    {
      code: `${imports}export const useTitle = (title: string) => {
  // why: TODO explain this effect later
  useEffect(() => { document.title = title }, [title])
}
`,
      errors: trivial("useEffect"),
    },
    {
      code: `${imports}export const useTitle = (title: string) => {
  // why: writes the document title
  useEffect(() => { document.title = title }, [title])
}
`,
      options: [{ minWords: 6 }],
      errors: trivial("useEffect", 6),
    },
    {
      code: 'import React from "react"\nexport const useStyles = () => {\n  React.useInsertionEffect(() => {})\n}\n',
      errors: missing("useInsertionEffect"),
    },
    {
      code: 'import { useLayoutEffect as layout } from "react"\nexport const useStyles = () => {\n  // why: a reason above another statement\n  const x = 1\n  layout(() => {}, [x])\n}\n',
      errors: missing("useLayoutEffect"),
    },
  ],
})
