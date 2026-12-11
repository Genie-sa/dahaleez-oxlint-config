import { ruleTester } from "../../../../test/rule-tester.ts"
import { validEffectCleanup } from "./valid-effect-cleanup.ts"

const effect = (body: string): string => `import { useEffect } from "react"
useEffect(() => {
  ${body}
}, [])`

const mismatch = { messageId: "mismatchedListener" }

ruleTester("tsx").run("valid-effect-cleanup", validEffectCleanup, {
  valid: [
    `import { useEffect } from "react"
export const run = (useEffect: Function) => useEffect(() => {
  window.addEventListener("resize", resize)
  return () => window.removeEventListener("focus", resize)
})`,
    `import * as React from "react"
React.useLayoutEffect(() => {
  const target = ref.current!
  const handler = listeners.resize
  const options = { capture: true, passive: true } as const
  target.addEventListener("resize", handler, options)
  const cleanup = () => target.removeEventListener("resize", listeners.resize, true)
  return cleanup
}, [])`,
    effect(`const target = globalThis
  target.addEventListener("resize", resize)
  window.document.addEventListener("click", click)
  return () => {
    removeEventListener("resize", resize)
    document.removeEventListener("click", click)
  }`),
    effect(`const name = "focus"
  addEventListener(name, focus, { passive: true })
  document.addEventListener("click", click, true)
  return () => {
    document.removeEventListener("click", click, { capture: true })
    window.removeEventListener(\`focus\`, focus, false)
  }`),
    effect(`window.addEventListener("resize", resize)`),
    effect(`window.addEventListener("resize", resize)
  return unsubscribe`),
    effect(`window.addEventListener("resize", resize)
  return () => window.removeEventListener("resize", () => resize())`),
    effect(`window.addEventListener("resize", resize, { capture: true, ...options })
  return () => window.removeEventListener("resize", resize)`),
    effect(`window.addEventListener(event, resize, capture)
  return () => window.removeEventListener("resize", resize, true)`),
    effect(`const controller = new AbortController()
  const options = { signal: controller.signal }
  window.addEventListener("resize", resize, options)
  return () => controller.abort()`),
    effect(`const addEventListener = store.subscribe
  addEventListener("resize", resize)
  return () => store.clear()`),
    effect(`const unused = () => window.addEventListener("resize", resize)
  return () => store.clear()`),
  ],
  invalid: [
    {
      code: effect(`target.addEventListener("click", click, { ...options, capture: true })
  return () => target.removeEventListener("click", click)`),
      errors: [mismatch],
    },
    {
      code: `import { useLayoutEffect as layout } from "react"
layout(() => {
  const event = "resize"
  window.addEventListener(event, handler)
  return () => window.removeEventListener("scroll", handler)
}, [])`,
      errors: [mismatch],
    },
    {
      code: `import React from "react"
React.useInsertionEffect(() => {
  document.body.addEventListener("click", click)
  return () => document.removeEventListener("click", click)
}, [])`,
      errors: [mismatch],
    },
    {
      code: effect(`target.addEventListener("focus", listeners.focus)
  return () => target.removeEventListener("focus", listeners.blur)`),
      errors: [mismatch],
    },
    {
      code: effect(`const handle = () => {}
  window.addEventListener("focus", handle)
  return () => {
    const handle = () => {}
    window.removeEventListener("focus", handle)
  }`),
      errors: [mismatch],
    },
    {
      code: effect(`const capture = true
  window.addEventListener("resize", resize, { capture })
  return () => window.removeEventListener("resize", resize)`),
      errors: [mismatch],
    },
    {
      code: effect(`window.addEventListener("resize", resize, false)
  return () => window.removeEventListener("resize", resize, { capture: true })`),
      errors: [mismatch],
    },
    {
      code: effect(`window.addEventListener("resize", resize)
  document.addEventListener("click", click)
  window.addEventListener("resize", resize, true)
  function cleanup() {
    window.removeEventListener("resize", resize)
  }
  return cleanup`),
      errors: [
        { ...mismatch, line: 4 },
        { ...mismatch, line: 5 },
      ],
    },
    {
      code: effect(`window.addEventListener("resize", resize)
  return () => {
    const unused = () => window.removeEventListener("resize", resize)
    stop()
  }`),
      errors: [mismatch],
    },
    {
      code: effect(`window.addEventListener("resize", () => resize())
  return () => window.removeEventListener("resize", resize)`),
      errors: [mismatch],
    },
  ],
})
